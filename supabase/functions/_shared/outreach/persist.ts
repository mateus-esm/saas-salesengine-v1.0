import type { DeliveryResult, OutreachLine } from "./providers.ts";
import { insertConversationOnce, updateConversationOnce } from "../conversation-once.ts";

export async function persistDeliveredMessage(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  input: {
    jobId: string;
    /** Nulos no job de follow-up agendado. */
    enrollmentId: string | null;
    sequenceId: string | null;
    stepPosition: number | null;
    followupId?: string | null;
    equipeId: string;
    leadId: string;
    text: string;
    line: OutreachLine;
    delivery: DeliveryResult;
    /** Sprint 19 — mensagem da fila (regra/disparo): outro rótulo na timeline. */
    activity?: { tipo: string; descricao: string; metadata?: Record<string, unknown> };
    openedVia?: string;
  },
): Promise<string> {
  const now = new Date().toISOString();
  const { data: existing, error: existingError } = await supabase
    .from("conversations")
    .select("id, status, opened_at, opened_via")
    .eq("lead_id", input.leadId)
    .eq("channel", "whatsapp")
    .neq("status", "deleted")
    .order("status", { ascending: true }) // 'active' < 'archived': prefere a ativa
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (existingError) throw existingError;

  const patch: Record<string, unknown> = { last_message_at: now };
  // Follow-up agendado não reescreve como a conversa foi aberta; cadência mantém o comportamento.
  if (!input.followupId || !existing?.opened_via) {
    patch.opened_via = input.openedVia && existing?.opened_via ? existing.opened_via : (input.openedVia ?? "cadence");
  }
  if (!existing?.opened_at) patch.opened_at = now;
  if (input.line.provider === "gptmaker") {
    patch.provider_channel_id = input.line.lineId;
  }
  if (input.line.provider === "solo") {
    patch.solo_instance_id = input.line.lineId;
  }
  if (input.delivery.providerChatId) {
    patch.gpt_maker_chat_id = input.delivery.providerChatId;
  }

  let conversationId: string;
  if (existing) {
    conversationId = existing.id;
    if (existing.status === "archived") {
      patch.status = "active";
      patch.archived_at = null;
    }
    conversationId = await updateConversationOnce(supabase, conversationId, patch, {
      lead_id: input.leadId,
      channel: "whatsapp",
    });
  } else {
    conversationId = (await insertConversationOnce(supabase, {
      lead_id: input.leadId,
      equipe_id: input.equipeId,
      channel: "whatsapp",
      status: "active",
      atendido_por_agente: false,
      unread_count: 0,
      ...patch,
    })).id;
  }

  const { error: messageError } = await supabase.from("messages").insert({
    lead_id: input.leadId,
    conversation_id: conversationId,
    content: input.text,
    sender_type: "agent",
    sender_id: null,
    provider: input.line.provider,
    provider_message_id: input.delivery.providerMessageId,
    created_at: now,
  });
  if (messageError) throw messageError;

  const { error: activityError } = await supabase.from("lead_activities")
    .insert(input.activity
      ? {
        lead_id: input.leadId,
        tipo: input.activity.tipo,
        descricao: input.activity.descricao,
        metadata: { provider: input.line.provider, line_key: input.line.key, ...(input.activity.metadata ?? {}) },
      }
      : {
      lead_id: input.leadId,
      tipo: "cadence_message_sent",
      descricao: input.followupId
        ? "Follow-up agendado enviado pelo Rev"
        : "Mensagem de cadência enviada pelo Rev",
      metadata: {
        job_id: input.jobId,
        enrollment_id: input.enrollmentId,
        sequence_id: input.sequenceId,
        step_position: input.stepPosition,
        provider: input.line.provider,
        line_key: input.line.key,
        ...(input.followupId ? { followup_id: input.followupId } : {}),
      },
    });
  if (activityError) throw activityError;
  return conversationId;
}
