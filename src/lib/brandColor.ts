// Sprint 19 · Rev 2 — a cor da marca no front, no formato dos tokens ("H S% L%").
import { contrastRatio, pickForeground } from "./contrast";

/** Laranja Rev #FF481E. */
export const REV_ORANGE = "11.2 100% 55.9%";
/** Grafite #141414: base e texto sobre o laranja (5,4:1). */
export const GRAPHITE = "0 0% 8%";
/** O laranja Solo anterior ao Rev 2; ainda gravado em niches.primary_color. */
const LEGACY_SOLO_ORANGE = "28 100% 50%";

const norm = (c: string) => c.trim().replace(/\s+/g, " ");

/**
 * A cor primária efetiva de um nicho. Vazio ou o laranja Solo legado viram o
 * Laranja Rev — sem migração de banco. Uma cor própria escolhida fica.
 */
export function resolvePrimary(color: string | null | undefined): string {
  if (!color || !color.trim()) return REV_ORANGE;
  const c = norm(color);
  return c === LEGACY_SOLO_ORANGE ? REV_ORANGE : c;
}

/**
 * Texto sobre a cor: branco quando ele vence; senão grafite (a voz da marca),
 * e preto puro só se o grafite não chegar a 4.5:1.
 */
export function foregroundFor(bg: string): string {
  const fg = pickForeground(bg);
  if (fg !== "0 0% 0%") return fg;
  return contrastRatio(bg, GRAPHITE) >= 4.5 ? GRAPHITE : fg;
}
