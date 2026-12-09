// ============================================================================
// Sprint 8.2 — a marca, num lugar só (lado servidor).
//
// "Sales Engine" estava escrito em quatro arquivos de src/ e em dois pontos do
// notification-dispatcher, cada um com seu próprio fallback. Renomear o produto
// virava uma caça a literais, e o gêmeo em src/config/brand.ts existe pela
// mesma razão do lado do app.
//
// Sprint 19 · Rev 2 — o produto passa a ser só Rev.
//
// PRODUTO ≠ EMPRESA. Rev é o software; Solo Ventures é quem emite a nota e
// assina o remetente do e-mail. Colapsar os dois num nome só quebraria a
// cobrança, então eles são campos separados de propósito.
// ============================================================================

export const BRAND = {
  /** O software. Rev de Receita e de Revolução: o produto é um motor de receita. */
  product: "Rev",
  /** A inteligência dentro do produto. */
  copilot: "Rev Copilot",
  /** Quem fatura, emite nota e assina o e-mail. */
  company: "Solo Ventures",
  tagline: "Seu motor de receita",
  slogan: "Times. Agentes. Automações. Um só motor de receita.",
  /**
   * Laranja Rev (IDV Rev 2). É a conversão exata de `--primary: 11.2 100% 55.9%`
   * em src/index.css — o e-mail e o app usam literalmente a mesma cor.
   */
  color: "#FF481E",
  /** Grafite: texto sobre o laranja (contraste 5,4:1; branco dá só 3,4:1). */
  graphite: "#141414",
} as const;

/** O laranja Solo anterior ao Rev 2, ainda gravado em niches.primary_color. */
const LEGACY_SOLO_ORANGE = "28 100% 50%";

/**
 * Sprint 19 · Rev 2 — a cor de nicho pronta para o e-mail.
 *
 * niches.primary_color guarda o token do front ("H S% L%"), não um hex; colado
 * direto em `background:` era CSS inválido e a faixa do e-mail sumia. Converte
 * para hex, traduz o laranja Solo legado para o Laranja Rev e cai na marca
 * quando não entende o valor.
 */
export function emailColor(value: string | null | undefined): string {
  const v = (value ?? "").trim().replace(/\s+/g, " ");
  if (!v) return BRAND.color;
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (v === LEGACY_SOLO_ORANGE) return BRAND.color;
  const m = /^(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(v);
  if (!m) return BRAND.color;
  const [h, s, l] = [Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100];
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

/**
 * O nome a exibir, na ordem: o que o painel configurou, o que o ambiente
 * definiu, e por fim a constante.
 *
 * O painel vem primeiro porque trocar o nome do produto não deve exigir deploy.
 */
export function platformName(settings?: Map<string, string>): string {
  return settings?.get("PLATFORM_NAME")?.trim()
    || Deno.env.get("PLATFORM_NAME")?.trim()
    || BRAND.product;
}
