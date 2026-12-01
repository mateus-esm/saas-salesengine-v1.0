// Sprint 19 — mensagens automáticas: eventos, destinatários e variáveis.
// As variáveis são as que outreach_message_context() (SQL) devolve.

export type RuleEvent =
  | "lead_created" | "referral_created" | "proposal_sent"
  | "meeting_scheduled" | "meeting_done" | "won" | "lost";
export type RuleRecipient = "lead" | "referrer" | "owner" | "team" | "phones";

export type OutreachRule = {
  id?: string;
  name: string;
  enabled: boolean;
  event: RuleEvent;
  entry_ids: string[];
  pipeline_ids: string[];
  recipient: RuleRecipient;
  extra_to: string[];
  channel: "whatsapp" | "email";
  body: string;
  subject: string | null;
  resend_template_id: string | null;
  start_button: boolean;
  button_text: string;
  delay_minutes: number;
  once_per_lead: boolean;
  commission_percent: number | null;
  manual_default: boolean;
  stats_30d?: Record<string, number>;
};

export const EVENT_LABEL: Record<RuleEvent, string> = {
  lead_created: "Novo lead (entrou por uma porta)",
  referral_created: "Nova indicação",
  proposal_sent: "Proposta enviada",
  meeting_scheduled: "Reunião agendada",
  meeting_done: "Reunião realizada",
  won: "Negócio ganho (fechamento)",
  lost: "Negócio perdido",
};

export const RECIPIENT_LABEL: Record<RuleRecipient, string> = {
  lead: "O lead / cliente",
  referrer: "Quem indicou",
  owner: "Responsável pelo negócio",
  team: "Toda a equipe",
  phones: "Números / e-mails fixos",
};

export const emptyRule = (buttonText = "Iniciar atendimento"): OutreachRule => ({
  name: "",
  enabled: false,
  event: "lead_created",
  entry_ids: [],
  pipeline_ids: [],
  recipient: "lead",
  extra_to: [],
  channel: "whatsapp",
  body: "",
  subject: null,
  resend_template_id: null,
  start_button: false,
  button_text: buttonText,
  delay_minutes: 0,
  once_per_lead: true,
  commission_percent: null,
  manual_default: true,
});

export const RULE_VARIABLES: Array<{ key: string; label: string; sample: string }> = [
  { key: "recipient.first_name", label: "Nome de quem recebe", sample: "João" },
  { key: "lead.name", label: "Lead", sample: "João Marcelo" },
  { key: "lead.first_name", label: "Primeiro nome do lead", sample: "João" },
  { key: "lead.phone", label: "Telefone do lead", sample: "85 99999-0000" },
  { key: "lead.email", label: "E-mail do lead", sample: "joao@email.com" },
  { key: "lead.channel", label: "Canal", sample: "Tráfego pago" },
  { key: "lead.source", label: "Fonte", sample: "Landing Page" },
  { key: "lead.observations", label: "Observações", sample: "Conta de R$ 800/mês" },
  { key: "lead.created_at", label: "Criado em", sample: "01/12/2026 09:30" },
  { key: "referrer.name", label: "Quem indicou", sample: "Carlos Lima" },
  { key: "referrer.first_name", label: "1º nome de quem indicou", sample: "Carlos" },
  { key: "owner.name", label: "Responsável", sample: "Ana Souza" },
  { key: "owner.phone", label: "WhatsApp do responsável", sample: "85 98888-0000" },
  { key: "deal.link", label: "Link do negócio no CRM", sample: "https://solon.soloventures.com.br/crm?opp=…" },
  { key: "deal.value", label: "Valor do negócio", sample: "R$ 24.000,00" },
  { key: "deal.stage", label: "Etapa", sample: "Negociação" },
  { key: "deal.pipeline", label: "Pipeline", sample: "Usinas - MMGD" },
  { key: "deal.proposal_link", label: "Link da proposta (PDF)", sample: "https://…/proposta.pdf" },
  { key: "deal.closed_at", label: "Data do fechamento", sample: "01/12/2026" },
  { key: "proposta.potencia_kwp", label: "Potência (kWp)", sample: "9.92" },
  { key: "proposta.condicoes_pagamento", label: "Condições de pagamento", sample: "À vista" },
  { key: "indicacao.comissao", label: "Comissão da indicação", sample: "R$ 480,00" },
  { key: "indicacao.percentual", label: "% da comissão", sample: "2%" },
  { key: "tenant.name", label: "Empresa", sample: "Solo Energia" },
];

const SAMPLES = Object.fromEntries(RULE_VARIABLES.map((v) => [v.key, v.sample]));

export function samplePreview(text: string): string {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_t, key: string) => SAMPLES[key] ?? `⟨${key}⟩`);
}

export function buttonHint(text: string) {
  return `\n\n👉 _Toque no botão abaixo ou responda: *${text}*_`;
}
