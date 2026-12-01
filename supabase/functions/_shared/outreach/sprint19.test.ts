// deno-lint-ignore-file no-import-prefix require-await
// Sprint 19 — texto das mensagens, passo de e-mail, canal pausado e botão.
import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { renderTemplate, resendTemplateVariables, textToEmailHtml } from "./render.ts";
import type { OutreachProvider } from "./providers.ts";
import { type JobContext, type OutreachJob, processOutreachBatch, type WorkerDependencies } from "./worker.ts";
import { validateSteps } from "./api-validation.ts";

const ctx = {
  lead: { name: "João Marcelo", first_name: "João", observations: "Sem observações" },
  deal: { link: "https://x/crm?opp=1", value: "R$ 24.000,00", proposal_link: "https://p.pdf" },
  proposta: { potencia_kwp: "9.92" },
  owner: { name: "Ana Souza" },
  recipient: { name: "Carlos Lima", first_name: "Carlos" },
  tenant: { name: "Solo Energia" },
};

Deno.test("renderTemplate resolve variáveis aninhadas e zera as desconhecidas", () => {
  assertEquals(
    renderTemplate("Olá, {{recipient.first_name}}! {{lead.name}} · {{deal.value}} · {{nada.aqui}}", ctx),
    "Olá, Carlos! João Marcelo · R$ 24.000,00 ·",
  );
});

Deno.test("textToEmailHtml escapa HTML, cria links e negrito", () => {
  const html = textToEmailHtml("Oi *João* <b>\nVeja https://a.b/c");
  assert(html.includes("<strong>João</strong>"));
  assert(html.includes("&lt;b&gt;"));
  assert(html.includes('<a href="https://a.b/c"'));
});

Deno.test("variáveis do template Resend usam o contexto e os fixos da equipe", () => {
  const vars = resendTemplateVariables(ctx, { link_calendario: "https://cal" });
  assertEquals(vars.name, "Carlos");
  assertEquals(vars.link_proposta, "https://p.pdf");
  assertEquals(vars.potencia, "9.92");
  assertEquals(vars.nome_consultor, "Ana Souza");
  assertEquals(vars.link_calendario, "https://cal");
});

Deno.test("validateSteps aceita e-mail com template sem texto e exige assunto sem template", () => {
  const steps = validateSteps([
    { position: 0, offset_minutes: 0, message_template: "", channel: "email", resend_template_id: "tpl" },
    { position: 1, offset_minutes: 1440, message_template: "Oi {{lead.first_name}}", channel: "whatsapp", start_button: true },
  ]);
  assertEquals(steps[0].channel, "email");
  assertEquals(steps[1].start_button, true);
  let failed = false;
  try {
    validateSteps([{ position: 0, offset_minutes: 0, message_template: "texto", channel: "email" }]);
  } catch {
    failed = true;
  }
  assert(failed);
});

const baseContext: JobContext = {
  lead: { id: "lead", name: "Maria", phone: "11999999999", source: "Ads", email: "m@x.com" },
  enrollment: { id: "enrollment", sequence_id: "sequence", paused_channels: [] },
  step: { message_template: "Oi {{lead.first_name}}" },
  settings: {
    provider: "solo",
    channel_id: null,
    solo_instance_id: "line-id",
    send_window_start: "00:00",
    send_window_end: "23:59",
    timezone: "America/Sao_Paulo",
    max_sends_per_line_hour: 30,
  },
  tenant: { name: "Tenant" },
};
const job: OutreachJob = { id: "j", equipe_id: "team", enrollment_id: "enrollment", step_id: "s", step_position: 1, lead_id: "lead" };

function deps(context: JobContext, provider: OutreachProvider, extra: Partial<WorkerDependencies> = {}) {
  const finishes: unknown[][] = [];
  const d: WorkerDependencies = {
    claim: async () => [job],
    loadContext: async () => context,
    isSuspended: async () => false,
    lineUsage: async () => 0,
    defer: async () => {},
    finish: async (...args) => {
      finishes.push(args);
    },
    persist: async () => "conv",
    provider: () => provider,
    now: () => new Date("2026-12-01T15:00:00Z"),
    ...extra,
  };
  return { d, finishes };
}

const neverProvider: OutreachProvider = {
  id: "solo",
  resolveLine: async () => ({ line: { provider: "solo", ref: "i", lineId: "l", key: "solo:l" } }),
  deliver: async () => {
    throw new Error("não devia enviar WhatsApp");
  },
};

Deno.test("canal pausado: passo pulado sem envio", async () => {
  const { d, finishes } = deps({ ...baseContext, enrollment: { id: "enrollment", sequence_id: "s", paused_channels: ["whatsapp"] } }, neverProvider);
  await processOutreachBatch(d);
  assertEquals(finishes[0].slice(0, 3), ["j", "skipped", "channel_paused"]);
});

Deno.test("passo de e-mail vai para deliverEmail, não para o WhatsApp", async () => {
  let called = 0;
  const { d, finishes } = deps({ ...baseContext, step: { message_template: "x", channel: "email", email_subject: "Oi" } }, neverProvider, {
    deliverEmail: async () => {
      called++;
      return { status: "sent", result: { provider: "resend" } };
    },
  });
  await processOutreachBatch(d);
  assertEquals(called, 1);
  assertEquals(finishes[0][1], "sent");
});

Deno.test("passo com botão manda os botões e a instrução no texto", async () => {
  let req: { text: string; buttons?: unknown[] } | null = null;
  const provider: OutreachProvider = {
    ...neverProvider,
    deliver: async (_line, r) => {
      req = r;
      return { outcome: "sent", retryable: false, providerStatus: 200, providerBody: {}, providerMessageId: "m", providerChatId: null };
    },
  };
  const { d } = deps({ ...baseContext, step: { message_template: "Oi {{lead.first_name}}", start_button: true } }, provider, {
    buttonText: () => "Iniciar atendimento Solo",
  });
  await processOutreachBatch(d);
  assert(req !== null);
  assertEquals((req as unknown as { buttons: Array<{ text: string }> }).buttons[0].text, "Iniciar atendimento Solo");
  assert((req as unknown as { text: string }).text.includes("Iniciar atendimento Solo"));
});
