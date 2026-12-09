// ============================================================================
// Sprint 19 — processa a fila outreach_messages (regras, disparo em massa,
// e-mail avulso). Chamado pelo outreach-worker a cada tick, depois da cadência.
//
//   WhatsApp -> Rev API (Whatsmiau) da equipe; com botão "Iniciar atendimento"
//               quando pedido (cai para texto se o aparelho/API recusar).
//   E-mail   -> Resend da equipe (texto próprio vira HTML, ou template publicado).
//
// Mensagem para um lead (o próprio, quem indicou, contato do disparo) entra no
// chat dele e na timeline; aviso para a equipe não.
// ============================================================================
import { normalizePhone } from "../phone.ts";
import { sendButtonsViaSolo, sendViaSolo } from "../solo-sender.ts";
import { loadResend, resendGetTemplate, resendSend, type ResendSettings } from "../resend.ts";
import { persistDeliveredMessage } from "./persist.ts";
import { renderTemplate, resendTemplateVariables, textToEmailHtml, type RenderContext } from "./render.ts";
import { nextAllowedSendTime } from "./schedule.ts";

export type QueuedMessage = {
  id: string;
  equipe_id: string;
  kind: "rule" | "broadcast" | "manual";
  rule_id: string | null;
  broadcast_id: string | null;
  event: string | null;
  lead_id: string | null;
  opportunity_id: string | null;
  recipient_kind: string;
  recipient_lead_id: string | null;
  recipient_name: string | null;
  channel: "whatsapp" | "email";
  to_address: string;
  subject: string | null;
  body: string;
  resend_template_id: string | null;
  start_button: boolean;
  button_text: string | null;
  attempts: number;
};

const CLIENT_FACING = new Set(["lead", "referrer", "contact"]);

/** O texto que vai junto do botão — aparelho sem botão ainda entende o que fazer. */
export function buttonHint(buttonText: string): string {
  return `\n\n👉 _Toque no botão abaixo ou responda: *${buttonText}*_`;
}

type TeamCache = {
  suspended: boolean;
  instance: { id: string; name: string } | null;
  instanceError: string | null;
  window: { start: string; end: string; timezone: string };
  resend: { apiKey: string; settings: ResendSettings } | null | undefined;
};

// deno-lint-ignore no-explicit-any
type Db = any;

async function teamInfo(db: Db, cache: Map<string, TeamCache>, equipeId: string): Promise<TeamCache> {
  const hit = cache.get(equipeId);
  if (hit) return hit;
  const [{ data: suspended }, { data: settings }, { data: instances }] = await Promise.all([
    db.rpc("tenant_is_suspended", { p_equipe_id: equipeId }),
    db.from("conversation_opener_settings")
      .select("solo_instance_id, send_window_start, send_window_end, timezone")
      .eq("equipe_id", equipeId).maybeSingle(),
    db.from("wpp_instances").select("id, instance_name, status").eq("equipe_id", equipeId),
  ]);
  const list = (instances ?? []) as Array<{ id: string; instance_name: string; status: string }>;
  const chosen = settings?.solo_instance_id
    ? list.find((i) => i.id === settings.solo_instance_id)
    : list.filter((i) => i.status === "connected").length === 1
    ? list.find((i) => i.status === "connected")
    : undefined;
  const info: TeamCache = {
    suspended: suspended === true,
    instance: chosen && chosen.status === "connected" ? { id: chosen.id, name: chosen.instance_name } : null,
    instanceError: !chosen
      ? (list.length ? "Escolha a linha Rev API em Outreach › Canal" : "Nenhuma linha Rev API (WhatsApp) conectada")
      : chosen.status !== "connected"
      ? "A linha Rev API escolhida está desconectada"
      : null,
    window: {
      start: String(settings?.send_window_start ?? "08:00").slice(0, 5),
      end: String(settings?.send_window_end ?? "20:00").slice(0, 5),
      timezone: settings?.timezone ?? "America/Sao_Paulo",
    },
    resend: undefined,
  };
  cache.set(equipeId, info);
  return info;
}

export async function processMessagesBatch(
  db: Db,
  limit = 20,
  now: () => Date = () => new Date(),
): Promise<{ claimed: number; sent: number; failed: number }> {
  const { data, error } = await db.rpc("crm_outreach_messages_claim", { p_limit: limit });
  if (error) throw error;
  const messages = (data ?? []) as QueuedMessage[];
  const teams = new Map<string, TeamCache>();
  const templateVars = new Map<string, string[] | null>();
  let sent = 0;
  let failed = 0;

  const finish = async (
    m: QueuedMessage,
    status: "sent" | "failed" | "skipped",
    err: string | null,
    providerId: string | null,
    subject: string | null,
    body: string | null,
    retryAfter: Date | null = null,
  ) => {
    const { error: finishError } = await db.rpc("crm_outreach_message_finish", {
      p_id: m.id,
      p_status: status,
      p_error: err,
      p_provider_message_id: providerId,
      p_subject: subject,
      p_body: body,
      p_retry_after: retryAfter?.toISOString() ?? null,
    });
    if (finishError) console.error("[outreach-messages] finish", m.id, finishError);
    if (status === "sent") sent++;
    else if (status === "failed") failed++;
  };

  for (const m of messages) {
    try {
      const team = await teamInfo(db, teams, m.equipe_id);
      if (team.suspended) {
        await finish(m, "skipped", "contract_suspended", null, null, null);
        continue;
      }
      // Janela de envio só para quem é cliente; aviso para a equipe sai na hora.
      if (CLIENT_FACING.has(m.recipient_kind)) {
        const current = now();
        const allowed = nextAllowedSendTime(current, team.window);
        if (allowed.getTime() > current.getTime()) {
          await db.from("outreach_messages")
            .update({ status: "queued", run_after: allowed.toISOString(), attempts: Math.max(0, m.attempts - 1), claimed_at: null })
            .eq("id", m.id);
          continue;
        }
      }

      const { data: ctx, error: ctxError } = await db.rpc("outreach_message_context", { p_message: m.id });
      if (ctxError) throw ctxError;
      const context = (ctx ?? {}) as RenderContext;

      if (m.channel === "whatsapp") {
        if (!team.instance) {
          await finish(m, "failed", team.instanceError, null, null, null);
          continue;
        }
        const phone = normalizePhone(m.to_address) ?? m.to_address;
        let text = renderTemplate(m.body, context);
        if (!text) {
          await finish(m, "failed", "Mensagem vazia", null, null, null);
          continue;
        }
        let result;
        const button = (m.button_text ?? "").trim();
        if (m.start_button && button) {
          text += buttonHint(button);
          result = await sendButtonsViaSolo({
            instanceName: team.instance.name,
            phone,
            text,
            buttons: [{ id: "start_service", text: button }],
          });
          if (!result.ok) {
            console.warn("[outreach-messages] botões recusados, enviando texto:", result.error);
            result = await sendViaSolo({ supabase: db, equipeId: m.equipe_id, instanceName: team.instance.name, phone, content: text });
          }
        } else {
          result = await sendViaSolo({ supabase: db, equipeId: m.equipe_id, instanceName: team.instance.name, phone, content: text });
        }
        if (!result.ok) {
          const transient = /\b(5\d\d|429)\b|timeout|abort|indispon/i.test(result.error ?? "");
          await finish(m, "failed", result.error ?? "Falha no envio", null, null, text, transient ? new Date(now().getTime() + 5 * 60_000) : null);
          continue;
        }
        if (m.recipient_lead_id) {
          try {
            await persistDeliveredMessage(db, {
              jobId: m.id,
              enrollmentId: null,
              sequenceId: null,
              stepPosition: null,
              equipeId: m.equipe_id,
              leadId: m.recipient_lead_id,
              text,
              line: { provider: "solo", ref: team.instance.name, lineId: team.instance.id, key: `solo:${team.instance.id}` },
              delivery: {
                outcome: "sent",
                retryable: false,
                providerStatus: null,
                providerBody: null,
                providerMessageId: result.providerMessageId ?? null,
                providerChatId: null,
              },
              openedVia: m.kind === "broadcast" ? "broadcast" : "outreach",
              activity: {
                tipo: "outreach_message_sent",
                descricao: m.kind === "broadcast" ? "Disparo em massa enviado pelo Rev" : "Mensagem automática enviada pelo Rev",
                metadata: { outreach_message_id: m.id, rule_id: m.rule_id, broadcast_id: m.broadcast_id, event: m.event },
              },
            });
          } catch (persistError) {
            console.error("[outreach-messages] persist", m.id, persistError);
          }
        }
        await finish(m, "sent", null, result.providerMessageId ?? null, null, text);
        continue;
      }

      // ── E-mail ──
      if (team.resend === undefined) {
        const loaded = await loadResend(db, m.equipe_id);
        team.resend = loaded ? { apiKey: loaded.apiKey, settings: loaded.settings } : null;
      }
      if (!team.resend) {
        await finish(m, "failed", "Resend não conectado (Integrações)", null, null, null);
        continue;
      }
      const settings = team.resend.settings;
      if (!settings.from) {
        await finish(m, "failed", "Defina o remetente do Resend (Integrações)", null, null, null);
        continue;
      }
      const subject = renderTemplate(m.subject, context) || null;
      const body = renderTemplate(m.body, context);
      let template: { id: string; variables: Record<string, string> } | null = null;
      if (m.resend_template_id) {
        let declared = templateVars.get(m.resend_template_id);
        if (declared === undefined) {
          const tpl = await resendGetTemplate(team.resend.apiKey, m.resend_template_id).catch(() => null);
          declared = tpl?.variables?.length ? tpl.variables : null;
          templateVars.set(m.resend_template_id, declared);
        }
        const all = resendTemplateVariables(context, settings.template_defaults ?? {});
        const variables = declared
          ? Object.fromEntries(declared.map((k) => [k, all[k] ?? ""]))
          : all;
        template = { id: m.resend_template_id, variables };
      } else if (!body) {
        await finish(m, "failed", "E-mail vazio", null, subject, null);
        continue;
      }
      const result = await resendSend({
        apiKey: team.resend.apiKey,
        from: settings.from,
        to: [m.to_address],
        bcc: settings.bcc ?? [],
        replyTo: settings.reply_to ?? null,
        subject: subject ?? (template ? null : String(context?.tenant && (context.tenant as Record<string, unknown>).name || "Mensagem")),
        html: template ? null : textToEmailHtml(body),
        text: template ? null : body,
        template,
        idempotencyKey: `rev-${m.id}`,
        tags: [{ name: "source", value: m.kind }],
      });
      if (!result.ok) {
        await finish(m, "failed", result.error ?? "Falha no Resend", null, subject, body,
          result.retryable ? new Date(now().getTime() + 5 * 60_000) : null);
        continue;
      }
      if (m.recipient_lead_id) {
        await db.from("lead_activities").insert({
          lead_id: m.recipient_lead_id,
          opportunity_id: m.opportunity_id,
          tipo: "email_sent",
          descricao: `E-mail enviado: ${subject ?? (template ? "template " + m.resend_template_id : "")}`,
          metadata: { outreach_message_id: m.id, resend_id: result.id, to: m.to_address, kind: m.kind },
        }).then(({ error: e }: { error: unknown }) => e && console.error("[outreach-messages] activity", e));
      }
      await finish(m, "sent", null, result.id, subject, template ? JSON.stringify(template.variables) : body);
    } catch (err) {
      console.error("[outreach-messages] falha", m.id, err);
      await finish(m, "failed", err instanceof Error ? err.message : String(err), null, null, null);
    }
  }
  return { claimed: messages.length, sent, failed };
}
