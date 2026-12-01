// deno-lint-ignore-file no-import-prefix
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkLeadInService } from "../_shared/outreach/in-service.ts";
import { processMessagesBatch } from "../_shared/outreach/messages.ts";
import { persistDeliveredMessage } from "../_shared/outreach/persist.ts";
import type { OutreachSettings } from "../_shared/outreach/providers.ts";
import { renderTemplate, resendTemplateVariables, textToEmailHtml } from "../_shared/outreach/render.ts";
import {
  type JobContext,
  type OutreachJob,
  processOutreachBatch,
} from "../_shared/outreach/worker.ts";
import { loadResend, resendGetTemplate, resendSend } from "../_shared/resend.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const expected = Deno.env.get("OUTREACH_WORKER_SECRET") ?? "";
  if (!expected || req.headers.get("x-outreach-secret") !== expected) {
    return json({ error: "unauthorized" }, 401);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const body = await req.json().catch(() => ({}));
  const limit = Math.min(Math.max(Number(body?.limit) || 20, 1), 100);

  // Texto do botão por equipe (o worker pega jobs de várias equipes).
  const buttonTexts = new Map<string, string>();
  const resendCache = new Map<string, Awaited<ReturnType<typeof loadResend>>>();
  const templateVarsCache = new Map<string, string[] | null>();

  try {
    const result = await processOutreachBatch({
      supabase,
      claim: async (batchLimit) => {
        const { data, error } = await supabase.rpc("crm_outreach_claim", {
          p_limit: batchLimit,
        });
        if (error) throw error;
        return (data ?? []) as OutreachJob[];
      },
      loadContext: async (job): Promise<JobContext> => {
        const isFollowup = !!job.followup_id;
        const [
          leadResult,
          enrollmentResult,
          stepResult,
          settingsResult,
          teamResult,
        ] = await Promise.all([
          supabase.from("leads").select("id, name, phone, source, email").eq(
            "id",
            job.lead_id,
          ).single(),
          // Follow-up agendado não tem inscrição nem passo: o texto está no job.
          isFollowup
            ? Promise.resolve({ data: null, error: null })
            : supabase.from("cadence_enrollments").select(
              "id, sequence_id, paused_channels",
            ).eq("id", job.enrollment_id).single(),
          isFollowup
            ? Promise.resolve({ data: null, error: null })
            : supabase.from("cadence_steps").select(
              "message_template, channel, email_subject, resend_template_id, start_button",
            ).eq("id", job.step_id).maybeSingle(),
          supabase.from("conversation_opener_settings")
            .select(
              "provider, channel_id, solo_instance_id, send_window_start, send_window_end, timezone, max_sends_per_line_hour, start_button_text",
            )
            .eq("equipe_id", job.equipe_id)
            .maybeSingle(),
          supabase.from("equipes").select("nome").eq("id", job.equipe_id)
            .single(),
        ]);
        for (
          const result of [
            leadResult,
            enrollmentResult,
            stepResult,
            settingsResult,
            teamResult,
          ]
        ) {
          if (result.error) throw result.error;
        }
        if (!leadResult.data) throw new Error("lead_not_found");
        if (!teamResult.data) throw new Error("team_not_found");
        if (isFollowup) {
          if (!job.message_text) throw new Error("followup_message_missing");
        } else {
          if (!enrollmentResult.data) throw new Error("enrollment_not_found");
          if (!stepResult.data?.message_template) {
            throw new Error("cadence_step_not_found");
          }
        }
        const rawSettings = (settingsResult.data ?? {}) as Partial<{
          provider: string;
          channel_id: string | null;
          solo_instance_id: string | null;
          send_window_start: string;
          send_window_end: string;
          timezone: string;
          max_sends_per_line_hour: number;
          start_button_text: string | null;
        }>;
        buttonTexts.set(job.equipe_id, rawSettings.start_button_text || "Iniciar atendimento");
        const provider: OutreachSettings["provider"] =
          rawSettings.provider === "solo" ? "solo" : "gptmaker";
        return {
          lead: leadResult.data,
          enrollment: isFollowup ? null : enrollmentResult.data,
          step: isFollowup
            ? { message_template: job.message_text as string }
            : stepResult.data!,
          settings: {
            provider,
            channel_id: rawSettings.channel_id ?? null,
            solo_instance_id: rawSettings.solo_instance_id ?? null,
            send_window_start: rawSettings.send_window_start ?? "08:00",
            send_window_end: rawSettings.send_window_end ?? "20:00",
            timezone: rawSettings.timezone ?? "America/Sao_Paulo",
            max_sends_per_line_hour: rawSettings.max_sends_per_line_hour ?? 30,
          },
          tenant: { name: teamResult.data.nome ?? null },
        };
      },
      buttonText: (equipeId) => buttonTexts.get(equipeId) ?? "Iniciar atendimento",
      deliverEmail: async (job, context) => {
        const email = String(context.lead.email ?? "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return { status: "skipped", error: "missing_email" };
        }
        if (!resendCache.has(job.equipe_id)) {
          resendCache.set(job.equipe_id, await loadResend(supabase, job.equipe_id));
        }
        const resend = resendCache.get(job.equipe_id);
        if (!resend) return { status: "failed", error: "Resend não conectado (Integrações)" };
        if (!resend.settings.from) return { status: "failed", error: "Defina o remetente do Resend" };
        // Mesmo contexto das mensagens automáticas: lead, negócio, proposta, responsável.
        const { data: ctxData } = await supabase.rpc("outreach_lead_context", {
          p_lead: job.lead_id,
        });
        const ctx = (ctxData ?? {
          lead: { name: context.lead.name ?? "", first_name: (context.lead.name ?? "").split(" ")[0] },
          tenant: { name: context.tenant.name ?? "" },
        }) as Record<string, unknown>;
        const subject = renderTemplate(context.step.email_subject, ctx) || null;
        const text = renderTemplate(context.step.message_template, ctx);
        const templateId = (context.step.resend_template_id ?? "").trim();
        let template: { id: string; variables: Record<string, string> } | null = null;
        if (templateId) {
          let declared = templateVarsCache.get(templateId);
          if (declared === undefined) {
            const tpl = await resendGetTemplate(resend.apiKey, templateId).catch(() => null);
            declared = tpl?.variables?.length ? tpl.variables : null;
            templateVarsCache.set(templateId, declared);
          }
          const all = resendTemplateVariables(ctx, resend.settings.template_defaults ?? {});
          template = {
            id: templateId,
            variables: declared ? Object.fromEntries(declared.map((k) => [k, all[k] ?? ""])) : all,
          };
        }
        const sent = await resendSend({
          apiKey: resend.apiKey,
          from: resend.settings.from,
          to: [email],
          bcc: resend.settings.bcc ?? [],
          replyTo: resend.settings.reply_to ?? null,
          subject: subject ?? (template ? null : context.tenant.name ?? "Mensagem"),
          html: template ? null : textToEmailHtml(text),
          text: template ? null : text,
          template,
          idempotencyKey: `rev-job-${job.id}`,
          tags: [{ name: "source", value: "cadence" }],
        });
        if (!sent.ok) {
          return { status: "failed", error: sent.error ?? "resend_failed", retryable: sent.retryable };
        }
        await supabase.from("lead_activities").insert({
          lead_id: job.lead_id,
          tipo: "email_sent",
          descricao: `E-mail da cadência enviado: ${subject ?? "template " + templateId}`,
          metadata: {
            job_id: job.id,
            enrollment_id: job.enrollment_id,
            sequence_id: context.enrollment?.sequence_id ?? null,
            step_position: job.step_position,
            resend_id: sent.id,
          },
        });
        return {
          status: "sent",
          result: {
            provider: "resend",
            line_key: "resend:" + job.equipe_id,
            rendered_message: template ? JSON.stringify(template.variables) : text,
            provider_status: sent.status,
            provider_response: { id: sent.id },
            provider_message_id: sent.id,
            provider_chat_id: null,
            conversation_id: null,
          },
        };
      },
      isSuspended: async (equipeId) => {
        const { data, error } = await supabase.rpc("tenant_is_suspended", {
          p_equipe_id: equipeId,
        });
        if (error) throw error;
        return data === true;
      },
      lineUsage: async (lineKey) => {
        const { data, error } = await supabase.rpc("crm_outreach_line_usage", {
          p_line_key: lineKey,
          p_window_minutes: 60,
        });
        if (error) throw error;
        return Number(data ?? 0);
      },
      defer: async (jobId, until, reason) => {
        const { error } = await supabase.rpc("crm_outreach_defer", {
          p_job_id: jobId,
          p_run_after: until.toISOString(),
          p_reason: reason,
        });
        if (error) throw error;
      },
      finish: async (jobId, status, errorMessage, delivery, retryable) => {
        const { error } = await supabase.rpc("crm_outreach_finish", {
          p_job_id: jobId,
          p_status: status,
          p_error: errorMessage,
          p_result: delivery,
          p_retryable: retryable,
        });
        if (error) throw error;
      },
      inService: async (job, now) =>
        await checkLeadInService(supabase, job.lead_id, now),
      cancelEnrollment: async (enrollmentId, reason) => {
        const { error } = await supabase.rpc("_outreach_cancel_enrollments", {
          p_ids: [enrollmentId],
          p_reason: reason,
        });
        if (error) throw error;
      },
      persist: async (job, context, text, line, delivery) =>
        await persistDeliveredMessage(supabase, {
          jobId: job.id,
          enrollmentId: job.enrollment_id,
          sequenceId: context.enrollment?.sequence_id ?? null,
          stepPosition: job.step_position,
          followupId: job.followup_id ?? null,
          equipeId: job.equipe_id,
          leadId: job.lead_id,
          text,
          line,
          delivery,
        }),
    }, limit);

    // Sprint 19 — fila de mensagens automáticas, disparos e e-mails avulsos.
    let messages = { claimed: 0, sent: 0, failed: 0 };
    try {
      messages = await processMessagesBatch(supabase, limit);
    } catch (error) {
      console.error("[outreach-worker] fila de mensagens:", error);
    }
    return json({ success: true, ...result, messages });
  } catch (error) {
    console.error("[outreach-worker] falha no lote:", error);
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
