/**
 * Sprint 8.2 — a marca, num lugar só.
 * Sprint 19 · Rev 2 — o produto passa a ser só **Rev** (IDV Rev 2).
 *
 * PRODUTO ≠ EMPRESA. Rev é o software; Solo Ventures é quem emite a nota,
 * assina o contrato e aparece no remetente do e-mail ("powered by Solo
 * Ventures"). Colapsar os dois num nome só quebraria a cobrança, então são
 * campos separados de propósito.
 *
 * O gêmeo do lado servidor é supabase/functions/_shared/brand.ts, e
 * src/__tests__/brand-consistency.test.ts falha se os nomes antigos reaparecerem
 * em qualquer fonte de src/ ou se o servidor divergir daqui.
 */
export const BRAND = {
  /** O software. Rev de Receita e de Revolução: o produto é um motor de receita. */
  product: "Rev",
  /** A inteligência dentro do produto: o mesmo símbolo, acordado. */
  copilot: "Rev Copilot",
  /** Quem fatura, emite nota e assina o e-mail. */
  company: "Solo Ventures",
  tagline: "Seu motor de receita",
  taglineEn: "Your revenue engine",
  slogan: "Times. Agentes. Automações. Um só motor de receita.",
  sloganEn: "Teams. Agents. Automations. One Revenue Engine.",
  /** CTA de referência da IDV. */
  cta: "Ligar o motor",
  /** Endereço e @ — "revbysolo" é só o endereço; o logo continua sendo rev. */
  site: "revbysolo.com",
  handle: "@revbysolo",
  /**
   * Laranja Rev. É `--primary: 11.2 100% 55.9%` de src/index.css convertido para
   * hex — o app e o e-mail usam literalmente a mesma cor.
   */
  color: "#FF481E",
  /** Grafite: base, fundos e texto sobre o laranja (contraste 5,4:1). */
  graphite: "#141414",
} as const;
