// ============================================================================
// Sprint 19 — ações da função `outreach` para mensagens automáticas, disparo
// em massa, e-mail avulso, pausa de cadência e a integração Resend.
// ============================================================================
import { highestRole } from "../team-access.ts";
import { HttpError, type TenantCaller } from "../tenant-auth.ts";
import {
  loadResend,
  resendCheckKey,
  resendListTemplates,
  resendSend,
  type ResendSettings,
} from "../resend.ts";
import { processMessagesBatch } from "./messages.ts";
import { renderTemplate, textToEmailHtml } from "./render.ts";

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Body = Record<string, any>;

const RULE_EVENTS = new Set([
  "lead_created",
  "referral_created",
  "proposal_sent",
  "meeting_scheduled",
  "meeting_done",
  "won",
  "lost",
]);
const RECIPIENTS = new Set(["lead", "referrer", "owner", "team", "phones"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const uuids = (v: unknown) =>
  Array.from(new Set((Array.isArray(v) ? v : []).map((x) => String(x).trim().toLowerCase()).filter((x) => UUID_RE.test(x))));

async function requireUser(caller: TenantCaller) {
  if (!caller.profileId) throw new HttpError("Só usuário autenticado", 403);
}

async function requireAdmin(db: Db, caller: TenantCaller) {
  await requireUser(caller);
  const { data: profile } = await db.from("profiles").select("user_id").eq("id", caller.profileId).maybeSingle();
  const { data: roles } = await db.from("user_roles").select("role").eq("user_id", profile?.user_id ?? "");
  if (highestRole((roles ?? []).map((r: { role: string }) => r.role)) === "user") {
    throw new HttpError("Só administradores alteram esta configuração", 403, "admin_only");
  }
}

async function teamLead(db: Db, caller: TenantCaller, leadId: string) {
  const { data, error } = await db.from("leads")
    .select("id, equipe_id, name, phone, email, referred_by_lead_id, deleted_at")
    .eq("id", leadId).maybeSingle();
  if (error) throw error;
  if (!data || data.equipe_id !== caller.equipeId || data.deleted_at) throw new HttpError("Lead não encontrado", 404);
  return data;
}

function addressFor(channel: string, raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (channel === "email") {
    const lower = value.toLowerCase();
    return EMAIL_RE.test(lower) ? lower : null;
  }
  let digits = value.replace(/\D/g, "");
  if ((digits.length === 10 || digits.length === 11) && !value.startsWith("+")) digits = "55" + digits;
  return digits.length >= 12 && digits.length <= 15 ? digits : null;
}

function validateRule(input: Body) {
  const name = text(input.name);
  if (!name) throw new HttpError("Dê um nome à mensagem");
  const event = text(input.event);
  if (!RULE_EVENTS.has(event)) throw new HttpError("Evento inválido");
  const recipient = text(input.recipient);
  if (!RECIPIENTS.has(recipient)) throw new HttpError("Destinatário inválido");
  const channel = input.channel === "email" ? "email" : "whatsapp";
  const body = typeof input.body === "string" ? input.body.trim() : "";
  const templateId = text(input.resend_template_id) || null;
  if (channel === "whatsapp" && !body) throw new HttpError("Escreva a mensagem");
  if (channel === "email" && !body && !templateId) throw new HttpError("Escreva o e-mail ou escolha um template do Resend");
  if (channel === "email" && !templateId && !text(input.subject)) throw new HttpError("Informe o assunto do e-mail");
  if (recipient === "referrer" && !["referral_created", "proposal_sent", "meeting_scheduled", "meeting_done", "won", "lost", "lead_created"].includes(event)) {
    throw new HttpError("Destinatário inválido para o evento");
  }
  const extra = (Array.isArray(input.extra_to) ? input.extra_to : String(input.extra_to ?? "").split(/[\n,;]+/))
    .map((x: unknown) => String(x).trim()).filter(Boolean);
  const extraTo: string[] = [];
  for (const raw of extra) {
    const addr = addressFor(channel, raw);
    if (!addr) throw new HttpError(`Destino inválido: ${raw}`);
    extraTo.push(addr);
  }
  if (recipient === "phones" && !extraTo.length) throw new HttpError("Informe ao menos um número/e-mail");
  const delay = Number(input.delay_minutes ?? 0);
  if (!Number.isInteger(delay) || delay < 0 || delay > 10080) throw new HttpError("Atraso inválido (0 a 10080 min)");
  const pct = input.commission_percent === null || input.commission_percent === "" || input.commission_percent === undefined
    ? null
    : Number(input.commission_percent);
  if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) throw new HttpError("Comissão inválida");
  return {
    name,
    enabled: input.enabled === true,
    event,
    entry_ids: event === "lead_created" ? uuids(input.entry_ids) : [],
    pipeline_ids: uuids(input.pipeline_ids),
    recipient,
    extra_to: recipient === "phones" ? extraTo : [],
    channel,
    body,
    subject: channel === "email" ? (text(input.subject) || null) : null,
    resend_template_id: channel === "email" ? templateId : null,
    start_button: channel === "whatsapp" && input.start_button === true,
    button_text: (text(input.button_text) || "Iniciar atendimento").slice(0, 20),
    delay_minutes: delay,
    once_per_lead: input.once_per_lead !== false,
    commission_percent: pct,
    manual_default: input.manual_default !== false,
  };
}

function validateSettings(input: Body): ResendSettings {
  const from = text(input.from);
  if (from && !/^(.+<)?[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>?$/.test(from)) throw new HttpError("Remetente inválido. Ex.: Empresa <contato@seudominio.com>");
  const replyTo = text(input.reply_to);
  if (replyTo && !EMAIL_RE.test(replyTo)) throw new HttpError("Reply-to inválido");
  const bcc = (Array.isArray(input.bcc) ? input.bcc : String(input.bcc ?? "").split(/[\n,;]+/))
    .map((x: unknown) => String(x).trim().toLowerCase()).filter(Boolean);
  for (const b of bcc) if (!EMAIL_RE.test(b)) throw new HttpError(`Cópia oculta inválida: ${b}`);
  const defaults: Record<string, string> = {};
  const rawDefaults = input.template_defaults && typeof input.template_defaults === "object" ? input.template_defaults : {};
  for (const [k, v] of Object.entries(rawDefaults)) {
    const key = String(k).trim();
    if (/^[A-Za-z0-9_]{1,50}$/.test(key) && String(v ?? "").trim()) defaults[key] = String(v).trim().slice(0, 2000);
  }
  return { from: from || undefined, reply_to: replyTo || undefined, bcc, template_defaults: defaults };
}

/** Devolve o corpo da resposta, ou undefined se a ação não é deste módulo. */
export async function handleMessagingAction(
  db: Db,
  caller: TenantCaller,
  action: string,
  body: Body,
): Promise<unknown | undefined> {
  switch (action) {
    // ── Mensagens automáticas ────────────────────────────────────────────
    case "list-rules": {
      const [rules, entries, pipelines, resend, settings, recent] = await Promise.all([
        db.from("outreach_rules").select("*").eq("equipe_id", caller.equipeId).order("created_at"),
        db.from("crm_entries").select("id, name, kind, active").eq("equipe_id", caller.equipeId).eq("active", true).order("name"),
        db.from("pipelines").select("id, name").eq("equipe_id", caller.equipeId).is("deleted_at", null).order("name"),
        db.from("crm_integrations").select("status, settings").eq("equipe_id", caller.equipeId).eq("provider", "resend").maybeSingle(),
        db.from("conversation_opener_settings").select("start_button_text").eq("equipe_id", caller.equipeId).maybeSingle(),
        db.from("outreach_messages")
          .select("rule_id, status")
          .eq("equipe_id", caller.equipeId).eq("kind", "rule")
          .gte("created_at", new Date(Date.now() - 30 * 86400_000).toISOString()).limit(5000),
      ]);
      for (const r of [rules, entries, pipelines, resend, settings, recent]) if (r.error) throw r.error;
      const stats: Record<string, Record<string, number>> = {};
      for (const m of recent.data ?? []) {
        if (!m.rule_id) continue;
        stats[m.rule_id] ??= {};
        stats[m.rule_id][m.status] = (stats[m.rule_id][m.status] ?? 0) + 1;
      }
      return {
        rules: (rules.data ?? []).map((r: Body) => ({ ...r, stats_30d: stats[r.id] ?? {} })),
        entries: entries.data ?? [],
        pipelines: pipelines.data ?? [],
        resend_connected: !!resend.data && resend.data.status !== "disconnected",
        resend_from: resend.data?.settings?.from ?? null,
        start_button_text: settings.data?.start_button_text ?? "Iniciar atendimento",
      };
    }

    case "upsert-rule": {
      await requireAdmin(db, caller);
      const input = (body.rule ?? {}) as Body;
      const row = validateRule(input);
      if (row.entry_ids.length) {
        const { data } = await db.from("crm_entries").select("id").eq("equipe_id", caller.equipeId).in("id", row.entry_ids);
        if ((data ?? []).length !== row.entry_ids.length) throw new HttpError("Porta inexistente neste time");
      }
      const id = text(input.id);
      if (id) {
        const { data, error } = await db.from("outreach_rules").update(row).eq("id", id).eq("equipe_id", caller.equipeId).select("*").maybeSingle();
        if (error) throw error;
        if (!data) throw new HttpError("Mensagem não encontrada", 404);
        return { rule: data };
      }
      const { data, error } = await db.from("outreach_rules").insert({ ...row, equipe_id: caller.equipeId }).select("*").single();
      if (error) throw error;
      return { rule: data };
    }

    case "delete-rule": {
      await requireAdmin(db, caller);
      const id = text(body.rule_id);
      await db.from("outreach_messages").update({ status: "cancelled", error: "rule_deleted", finished_at: new Date().toISOString() })
        .eq("rule_id", id).eq("equipe_id", caller.equipeId).eq("status", "queued");
      const { error } = await db.from("outreach_rules").delete().eq("id", id).eq("equipe_id", caller.equipeId);
      if (error) throw error;
      return { deleted: true };
    }

    // Cadastro manual: dispara as mensagens escolhidas na tela para este lead.
    case "fire-rules": {
      await requireUser(caller);
      const lead = await teamLead(db, caller, text(body.lead_id));
      const ruleIds = uuids(body.rule_ids);
      if (!ruleIds.length) return { queued: 0 };
      const { data: rules, error } = await db.from("outreach_rules").select("id, event")
        .eq("equipe_id", caller.equipeId).in("id", ruleIds);
      if (error) throw error;
      const byEvent = new Map<string, string[]>();
      for (const r of rules ?? []) byEvent.set(r.event, [...(byEvent.get(r.event) ?? []), r.id]);
      let queued = 0;
      for (const [event, ids] of byEvent) {
        const { data, error: fireError } = await db.rpc("_outreach_fire", {
          p_equipe: caller.equipeId,
          p_event: event,
          p_lead: lead.id,
          p_opp: text(body.opportunity_id) || null,
          p_event_ref: `manual:${lead.id}:${event}`,
          p_entry: null,
          p_rule_ids: ids,
          p_by: caller.profileId,
        });
        if (fireError) throw fireError;
        queued += Number(data ?? 0);
      }
      if (queued) await processMessagesBatch(db, 10).catch((e) => console.error("[outreach] envio imediato", e));
      return { queued };
    }

    case "preview": {
      await requireUser(caller);
      let leadId = text(body.lead_id);
      if (!leadId) {
        const { data } = await db.from("opportunities").select("lead_id").eq("equipe_id", caller.equipeId)
          .is("deleted_at", null).order("updated_at", { ascending: false }).limit(1).maybeSingle();
        leadId = data?.lead_id ?? "";
      }
      if (!leadId) return { text: renderTemplate(body.text, {}), lead_id: null };
      await teamLead(db, caller, leadId);
      const { data: ctx, error } = await db.rpc("outreach_lead_context", { p_lead: leadId });
      if (error) throw error;
      return { text: renderTemplate(body.text, ctx ?? {}), subject: renderTemplate(body.subject, ctx ?? {}), lead_id: leadId, context: ctx };
    }

    // ── Disparo em massa ─────────────────────────────────────────────────
    case "broadcast-create": {
      await requireAdmin(db, caller);
      const channel = body.channel === "email" ? "email" : "whatsapp";
      const name = text(body.name) || `Disparo ${new Date().toLocaleDateString("pt-BR")}`;
      const msg = typeof body.body === "string" ? body.body.trim() : "";
      const templateId = channel === "email" ? (text(body.resend_template_id) || null) : null;
      const subject = channel === "email" ? (text(body.subject) || null) : null;
      if (channel === "whatsapp" && !msg) throw new HttpError("Escreva a mensagem");
      if (channel === "email" && !msg && !templateId) throw new HttpError("Escreva o e-mail ou escolha um template");
      if (channel === "email" && !templateId && !subject) throw new HttpError("Informe o assunto");
      const leadIds = uuids(body.lead_ids);
      if (!leadIds.length) throw new HttpError("Selecione os contatos");
      if (leadIds.length > 2000) throw new HttpError("Máximo de 2000 contatos por disparo");
      const interval = Math.max(0, Math.min(3600, Number(body.interval_seconds ?? (channel === "whatsapp" ? 20 : 1)) || 0));
      if (channel === "email") {
        const resend = await loadResend(db, caller.equipeId);
        if (!resend?.settings.from) throw new HttpError("Conecte o Resend e defina o remetente em Integrações");
      }
      const leads: Body[] = [];
      for (let i = 0; i < leadIds.length; i += 500) {
        const { data, error } = await db.from("leads").select("id, name, phone, email")
          .eq("equipe_id", caller.equipeId).is("deleted_at", null).in("id", leadIds.slice(i, i + 500));
        if (error) throw error;
        leads.push(...(data ?? []));
      }
      const { data: broadcast, error: bError } = await db.from("outreach_broadcasts").insert({
        equipe_id: caller.equipeId,
        name,
        channel,
        body: msg,
        subject,
        resend_template_id: templateId,
        start_button: channel === "whatsapp" && body.start_button === true,
        button_text: (text(body.button_text) || "Iniciar atendimento").slice(0, 20),
        interval_seconds: interval,
        created_by: caller.profileId,
      }).select("*").single();
      if (bError) throw bError;
      const start = Date.now() + 5_000;
      const rows: Body[] = [];
      const skipped: string[] = [];
      const seen = new Set<string>();
      for (const lead of leads) {
        const addr = addressFor(channel, channel === "email" ? lead.email : lead.phone);
        if (!addr || seen.has(addr)) {
          skipped.push(lead.name ?? lead.id);
          continue;
        }
        seen.add(addr);
        rows.push({
          equipe_id: caller.equipeId,
          kind: "broadcast",
          broadcast_id: broadcast.id,
          event: "broadcast",
          lead_id: lead.id,
          recipient_kind: "contact",
          recipient_lead_id: lead.id,
          recipient_name: lead.name,
          channel,
          to_address: addr,
          subject,
          body: msg,
          resend_template_id: templateId,
          start_button: broadcast.start_button,
          button_text: broadcast.button_text,
          dedupe_key: `broadcast:${broadcast.id}:${lead.id}`,
          run_after: new Date(start + rows.length * interval * 1000).toISOString(),
          created_by: caller.profileId,
        });
      }
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await db.from("outreach_messages").insert(rows.slice(i, i + 500));
        if (error) throw error;
      }
      await db.from("outreach_broadcasts").update({ total: rows.length }).eq("id", broadcast.id);
      const minutes = Math.ceil((rows.length * interval) / 60);
      return { broadcast_id: broadcast.id, queued: rows.length, skipped: skipped.length, skipped_names: skipped.slice(0, 20), eta_minutes: minutes };
    }

    case "broadcast-list": {
      await requireUser(caller);
      const { data: list, error } = await db.from("outreach_broadcasts").select("*")
        .eq("equipe_id", caller.equipeId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      const ids = (list ?? []).map((b: Body) => b.id);
      const counts: Record<string, Record<string, number>> = {};
      if (ids.length) {
        const { data: msgs } = await db.from("outreach_messages").select("broadcast_id, status").in("broadcast_id", ids).limit(20000);
        for (const m of msgs ?? []) {
          counts[m.broadcast_id] ??= {};
          counts[m.broadcast_id][m.status] = (counts[m.broadcast_id][m.status] ?? 0) + 1;
        }
      }
      return { broadcasts: (list ?? []).map((b: Body) => ({ ...b, counts: counts[b.id] ?? {} })) };
    }

    case "broadcast-cancel": {
      await requireAdmin(db, caller);
      const { data, error } = await db.from("outreach_messages")
        .update({ status: "cancelled", error: "broadcast_cancelled", finished_at: new Date().toISOString() })
        .eq("broadcast_id", text(body.broadcast_id)).eq("equipe_id", caller.equipeId).eq("status", "queued").select("id");
      if (error) throw error;
      return { cancelled: (data ?? []).length };
    }

    // ── E-mail avulso pelo CRM ───────────────────────────────────────────
    case "send-email": {
      await requireUser(caller);
      const lead = await teamLead(db, caller, text(body.lead_id));
      const to = addressFor("email", text(body.to) || lead.email);
      if (!to) throw new HttpError("O contato não tem e-mail válido");
      const subject = text(body.subject) || null;
      const msg = typeof body.body === "string" ? body.body.trim() : "";
      const templateId = text(body.resend_template_id) || null;
      if (!templateId && (!subject || !msg)) throw new HttpError("Preencha assunto e mensagem");
      const resend = await loadResend(db, caller.equipeId);
      if (!resend?.settings.from) throw new HttpError("Conecte o Resend e defina o remetente em Integrações");
      const { data: row, error } = await db.from("outreach_messages").insert({
        equipe_id: caller.equipeId,
        kind: "manual",
        event: "manual_email",
        lead_id: lead.id,
        opportunity_id: text(body.opportunity_id) || null,
        recipient_kind: "contact",
        recipient_lead_id: lead.id,
        recipient_name: lead.name,
        channel: "email",
        to_address: to,
        subject,
        body: msg,
        resend_template_id: templateId,
        created_by: caller.profileId,
        run_after: new Date().toISOString(),
      }).select("id").single();
      if (error) throw error;
      await processMessagesBatch(db, 10);
      const { data: done } = await db.from("outreach_messages").select("status, error").eq("id", row.id).single();
      if (done?.status === "failed") throw new HttpError(done.error ?? "Falha no envio");
      return { message_id: row.id, status: done?.status ?? "queued" };
    }

    // ── Painel do lead: cadências (pausar canal) e mensagens ─────────────
    case "lead-outreach": {
      await requireUser(caller);
      const lead = await teamLead(db, caller, text(body.lead_id));
      const [enrollments, messages] = await Promise.all([
        db.from("cadence_enrollments")
          .select("id, status, paused_channels, started_at, cancel_reason, sequence:cadence_sequences(id, name), outreach_jobs(id, step_position, status, run_after, finished_at, skip_reason, last_error, step:cadence_steps(channel))")
          .eq("equipe_id", caller.equipeId).eq("lead_id", lead.id).order("created_at", { ascending: false }).limit(10),
        db.from("outreach_messages")
          .select("id, kind, event, channel, to_address, recipient_kind, status, error, run_after, finished_at, rendered_subject, created_at, rule:outreach_rules(name), broadcast:outreach_broadcasts(name)")
          .eq("equipe_id", caller.equipeId).or(`lead_id.eq.${lead.id},recipient_lead_id.eq.${lead.id}`)
          .order("created_at", { ascending: false }).limit(30),
      ]);
      if (enrollments.error) throw enrollments.error;
      if (messages.error) throw messages.error;
      return { lead: { id: lead.id, email: lead.email, phone: lead.phone }, enrollments: enrollments.data ?? [], messages: messages.data ?? [] };
    }

    case "pause-channel": {
      await requireUser(caller);
      const channel = body.channel === "email" ? "email" : "whatsapp";
      const { data: enrollment, error } = await db.from("cadence_enrollments").select("id, equipe_id, paused_channels")
        .eq("id", text(body.enrollment_id)).maybeSingle();
      if (error) throw error;
      if (!enrollment || enrollment.equipe_id !== caller.equipeId) throw new HttpError("Cadência não encontrada", 404);
      const current = new Set<string>(enrollment.paused_channels ?? []);
      if (body.paused === false) current.delete(channel);
      else current.add(channel);
      const { error: upError } = await db.from("cadence_enrollments").update({ paused_channels: [...current] }).eq("id", enrollment.id);
      if (upError) throw upError;
      return { paused_channels: [...current] };
    }

    // ── Resend ───────────────────────────────────────────────────────────
    case "resend-get": {
      await requireUser(caller);
      const { data } = await db.from("crm_integrations").select("status, key_last4, settings, updated_at")
        .eq("equipe_id", caller.equipeId).eq("provider", "resend").maybeSingle();
      if (!data || data.status === "disconnected") return { connected: false };
      let templates: unknown[] = [];
      let templatesError: string | null = null;
      if (body.with_templates !== false) {
        const resend = await loadResend(db, caller.equipeId);
        if (resend) {
          try {
            templates = await resendListTemplates(resend.apiKey);
          } catch (e) {
            templatesError = e instanceof Error ? e.message : String(e);
          }
        }
      }
      return { connected: true, key_last4: data.key_last4, settings: data.settings ?? {}, templates, templates_error: templatesError };
    }

    case "resend-connect": {
      await requireAdmin(db, caller);
      const apiKey = text(body.api_key);
      const settings = validateSettings(body.settings ?? {});
      if (apiKey) {
        if (!/^re_[A-Za-z0-9_]{8,}$/.test(apiKey)) throw new HttpError("Chave do Resend inválida (começa com re_)");
        const check = await resendCheckKey(apiKey);
        if (!check.ok) throw new HttpError("O Resend recusou a chave: " + (check.error ?? ""));
        const { error } = await db.rpc("_crm_integration_store_key", {
          p_equipe_id: caller.equipeId,
          p_provider: "resend",
          p_key: apiKey,
          p_accounts: check.domains,
          p_settings: settings,
          p_user: caller.profileId,
        });
        if (error) throw error;
        // Sem merge: o que a tela mandou é a configuração inteira.
        await db.from("crm_integrations").update({ settings }).eq("equipe_id", caller.equipeId).eq("provider", "resend");
        return { connected: true, domains: check.domains };
      }
      const { data, error } = await db.from("crm_integrations").update({ settings, updated_at: new Date().toISOString() })
        .eq("equipe_id", caller.equipeId).eq("provider", "resend").neq("status", "disconnected").select("id");
      if (error) throw error;
      if (!(data ?? []).length) throw new HttpError("Informe a chave do Resend para conectar");
      return { connected: true };
    }

    case "resend-disconnect": {
      await requireAdmin(db, caller);
      const { error } = await db.rpc("_crm_integration_disconnect", { p_equipe_id: caller.equipeId, p_provider: "resend" });
      if (error) throw error;
      return { connected: false };
    }

    case "resend-test": {
      await requireAdmin(db, caller);
      const to = addressFor("email", text(body.to));
      if (!to) throw new HttpError("E-mail de teste inválido");
      const resend = await loadResend(db, caller.equipeId);
      if (!resend) throw new HttpError("Resend não conectado");
      if (!resend.settings.from) throw new HttpError("Defina o remetente");
      const result = await resendSend({
        apiKey: resend.apiKey,
        from: resend.settings.from,
        to: [to],
        replyTo: resend.settings.reply_to ?? null,
        subject: "Teste de envio — Rev",
        html: textToEmailHtml("Olá! Este é um *teste* de envio do Rev pelo Resend.\nSe chegou, está tudo certo. ✅"),
        text: "Olá! Este é um teste de envio do Rev pelo Resend. Se chegou, está tudo certo.",
      });
      if (!result.ok) throw new HttpError(result.error ?? "Falha no envio");
      return { sent: true, id: result.id };
    }

    case "update-button-text": {
      await requireAdmin(db, caller);
      const value = text(body.start_button_text).slice(0, 20) || "Iniciar atendimento";
      const { error } = await db.from("conversation_opener_settings").upsert(
        { equipe_id: caller.equipeId, start_button_text: value },
        { onConflict: "equipe_id" },
      );
      if (error) throw error;
      return { start_button_text: value };
    }
  }
  return undefined;
}
