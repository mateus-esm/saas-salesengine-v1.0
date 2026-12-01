// ============================================================================
// Sprint 19 — texto das mensagens automáticas, disparos e e-mails.
//
// `{{lead.first_name}}`, `{{deal.link}}`, `{{proposta.potencia_kwp}}`…: o
// contexto vem de outreach_message_context() (SQL). Variável sem valor vira
// texto vazio; linhas que ficaram só com o rótulo continuam (o dono vê na
// prévia).
// ============================================================================

export type RenderContext = Record<string, unknown>;

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g;

export function lookup(ctx: RenderContext, path: string): string {
  let cur: unknown = ctx;
  for (const part of path.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return "";
    }
  }
  if (cur === null || cur === undefined) return "";
  if (typeof cur === "object") return "";
  return String(cur);
}

export function renderTemplate(template: string | null | undefined, ctx: RenderContext): string {
  return String(template ?? "").replace(PLACEHOLDER, (_m, key: string) => lookup(ctx, key)).trim();
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Texto (com a marcação do WhatsApp) -> HTML simples de e-mail. */
export function textToEmailHtml(text: string, brand = "#0f766e"): string {
  const lines = escapeHtml(text).split("\n").map((line) =>
    line
      .replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" style="color:${brand}">$1</a>`)
      .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=$|[\s).,!?:;])/g, "$1<strong>$2</strong>")
      .replace(/(^|[\s(])_(?!\s)([^_\n]+?)_(?=$|[\s).,!?:;])/g, "$1<em>$2</em>")
  );
  const body = lines.join("<br>");
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#1f2937">` +
    `<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px;font-size:15px;line-height:1.6">${body}</div>` +
    `</body></html>`;
}

/** Variáveis mandadas a um template do Resend (mesmos nomes do fluxo do n8n). */
export function resendTemplateVariables(
  ctx: RenderContext,
  defaults: Record<string, string> = {},
): Record<string, string> {
  // Links fixos (calendário, WhatsApp, calculadora…) vêm das configurações do
  // Resend da equipe — nada de dado de cliente no código.
  const vars: Record<string, string> = { ...defaults };
  const set = (key: string, value: string) => {
    if (value) vars[key] = value;
  };
  set("name", lookup(ctx, "recipient.first_name") || lookup(ctx, "lead.first_name") || "Cliente");
  set("nome", lookup(ctx, "recipient.name") || lookup(ctx, "lead.name"));
  set("link_proposta", lookup(ctx, "deal.proposal_link"));
  set("potencia", lookup(ctx, "proposta.potencia_kwp"));
  set("economia", lookup(ctx, "proposta.percentual_economia"));
  set("valor", lookup(ctx, "deal.value"));
  set("nome_consultor", lookup(ctx, "owner.name"));
  if (!vars.nome_consultor) vars.nome_consultor = `Equipe ${lookup(ctx, "tenant.name")}`.trim();
  return vars;
}
