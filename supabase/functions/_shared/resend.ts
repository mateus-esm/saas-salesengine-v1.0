// ============================================================================
// Sprint 19 — Resend (e-mail) por equipe.
//
// A chave fica no Vault (crm_integrations.provider = 'resend'); settings guarda
// o remetente, o reply-to, a cópia oculta e as variáveis fixas dos templates
// (link do calendário, WhatsApp, calculadora…), as mesmas do fluxo do n8n.
// ============================================================================

const BASE = "https://api.resend.com";

export interface ResendSettings {
  from?: string;
  reply_to?: string;
  bcc?: string[];
  /** Variáveis fixas mandadas a todo template (link_calendario, link_whatsapp…). */
  template_defaults?: Record<string, string>;
}

export interface ResendSendInput {
  apiKey: string;
  from: string;
  to: string[];
  subject?: string | null;
  html?: string | null;
  text?: string | null;
  bcc?: string[];
  replyTo?: string | null;
  template?: { id: string; variables: Record<string, string | number> } | null;
  idempotencyKey?: string | null;
  tags?: Array<{ name: string; value: string }>;
}

export interface ResendResult {
  ok: boolean;
  id: string | null;
  status: number | null;
  error?: string;
  /** 429/5xx/rede: vale tentar de novo depois. */
  retryable: boolean;
}

function headers(apiKey: string, extra: Record<string, string> = {}) {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "User-Agent": "rev-outreach/1.0",
    ...extra,
  };
}

function errorText(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const msg = b.message ?? b.error ?? b.name;
    if (typeof msg === "string" && msg) return `Resend ${status}: ${msg}`;
  }
  return `Resend ${status}`;
}

export async function resendSend(input: ResendSendInput): Promise<ResendResult> {
  const payload: Record<string, unknown> = {
    from: input.from,
    to: input.to,
  };
  if (input.subject) payload.subject = input.subject;
  if (input.bcc?.length) payload.bcc = input.bcc;
  if (input.replyTo) payload.reply_to = input.replyTo;
  if (input.tags?.length) payload.tags = input.tags;
  if (input.template) {
    payload.template = input.template;
  } else {
    if (input.html) payload.html = input.html;
    if (input.text) payload.text = input.text;
  }
  const extra: Record<string, string> = {};
  if (input.idempotencyKey) extra["Idempotency-Key"] = input.idempotencyKey.slice(0, 256);
  try {
    const res = await fetch(`${BASE}/emails`, {
      method: "POST",
      headers: headers(input.apiKey, extra),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    const body = await res.json().catch(() => null) as Record<string, unknown> | null;
    if (res.ok && typeof body?.id === "string") {
      return { ok: true, id: body.id, status: res.status, retryable: false };
    }
    return {
      ok: false,
      id: null,
      status: res.status,
      error: errorText(body, res.status),
      retryable: res.status === 429 || res.status >= 500,
    };
  } catch (error) {
    return {
      ok: false,
      id: null,
      status: null,
      error: `Resend indisponível: ${error instanceof Error ? error.message : String(error)}`,
      retryable: true,
    };
  }
}

async function resendGet(apiKey: string, path: string) {
  const res = await fetch(`${BASE}${path}`, {
    headers: headers(apiKey),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body };
}

export type ResendTemplate = {
  id: string;
  name: string;
  alias?: string | null;
  status?: string;
  subject?: string | null;
  variables?: string[];
};

/** Templates publicados (até 100). */
export async function resendListTemplates(apiKey: string): Promise<ResendTemplate[]> {
  const res = await resendGet(apiKey, "/templates?limit=100");
  if (!res.ok) throw new Error(errorText(res.body, res.status));
  const data = Array.isArray((res.body as { data?: unknown })?.data) ? (res.body as { data: unknown[] }).data : [];
  return data.map((t) => {
    const row = t as Record<string, unknown>;
    return {
      id: String(row.id),
      name: String(row.name ?? row.alias ?? row.id),
      alias: (row.alias as string | null) ?? null,
      status: row.status as string | undefined,
    };
  });
}

/** Um template com as chaves de variável que ele declara. */
export async function resendGetTemplate(apiKey: string, id: string): Promise<ResendTemplate | null> {
  const res = await resendGet(apiKey, `/templates/${encodeURIComponent(id)}`);
  if (!res.ok) return null;
  const row = res.body as Record<string, unknown>;
  const vars = Array.isArray(row.variables) ? row.variables : [];
  return {
    id: String(row.id),
    name: String(row.name ?? id),
    alias: (row.alias as string | null) ?? null,
    status: row.status as string | undefined,
    subject: (row.subject as string | null) ?? null,
    variables: vars.map((v) => String((v as Record<string, unknown>).key ?? "")).filter(Boolean),
  };
}

/** Confere a chave: lista os domínios. */
export async function resendCheckKey(apiKey: string): Promise<{ ok: boolean; domains: Array<{ name: string; status: string }>; error?: string }> {
  try {
    const res = await resendGet(apiKey, "/domains");
    if (!res.ok) return { ok: false, domains: [], error: errorText(res.body, res.status) };
    const data = Array.isArray((res.body as { data?: unknown })?.data) ? (res.body as { data: unknown[] }).data : [];
    return {
      ok: true,
      domains: data.map((d) => ({
        name: String((d as Record<string, unknown>).name ?? ""),
        status: String((d as Record<string, unknown>).status ?? ""),
      })),
    };
  } catch (error) {
    return { ok: false, domains: [], error: error instanceof Error ? error.message : String(error) };
  }
}

/** Integração Resend da equipe (chave do Vault + settings). null = não conectada. */
export async function loadResend(
  // deno-lint-ignore no-explicit-any
  db: any,
  equipeId: string,
): Promise<{ id: string; apiKey: string; settings: ResendSettings } | null> {
  const { data: integ, error } = await db.from("crm_integrations")
    .select("id, status, settings").eq("equipe_id", equipeId).eq("provider", "resend").maybeSingle();
  if (error) throw error;
  if (!integ || integ.status === "disconnected") return null;
  const { data: key, error: keyError } = await db.rpc("_crm_integration_key", { p_integration_id: integ.id });
  if (keyError) throw keyError;
  if (!key) return null;
  return { id: integ.id, apiKey: String(key), settings: (integ.settings ?? {}) as ResendSettings };
}
