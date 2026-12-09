// Sprint 19 · Rev 2 — geometria oficial da marca, copiada dos SVGs da IDV
// (SV01 Rev - IDV/Rev 2 - IDV/Rev 2/Arquivos da marca). Não redesenhe: o
// nome "rev" nunca é digitado numa fonte, é sempre este desenho.

/** Símbolo (disco com três câmaras), corte normal: viewBox -86 -86 172 172. */
export const SYMBOL_PATHS = [
  "M77.47 -24.34A81.20 81.20 0 0 1 39.75 70.81A373.87 373.87 0 0 0 77.47 -24.34Z",
  "M-1.53 81.19A81.20 81.20 0 0 1 -78.05 -22.40A373.87 373.87 0 0 0 -1.53 81.19Z",
  "M-73.65 -34.20A81.20 81.20 0 0 1 59.15 -55.63A373.87 373.87 0 0 0 -73.65 -34.20Z",
] as const;
export const SYMBOL_STROKE = 5.6;

/** Corte pequeno (abaixo de 32 px): folgas maiores, lê bem até 16 px. */
export const SYMBOL_PATHS_SMALL = [
  "M75.82 -25.51A80.00 80.00 0 0 1 36.95 70.95A1255.50 1255.50 0 0 0 75.82 -25.51Z",
  "M-6.73 79.72A80.00 80.00 0 0 1 -78.87 -13.39A1255.50 1255.50 0 0 0 -6.73 79.72Z",
  "M-67.49 -42.96A80.00 80.00 0 0 1 52.67 -60.22A1255.50 1255.50 0 0 0 -67.49 -42.96Z",
] as const;
export const SYMBOL_STROKE_SMALL = 8;

/** Nome "rev": viewBox 0 -102.5 291.57 105. */
export const WORDMARK_PATH =
  "M30.00 -86.87L29.97 -98.87A1.40 1.40 0 0 0 28.60 -100.00L1.13 -99.97A1.40 1.40 0 0 0 0.00 -98.60L0.03 -1.13A1.40 1.40 0 0 0 1.40 -0.00L28.87 -0.03A1.40 1.40 0 0 0 30.00 -1.40L30.01 -46.68A57.19 57.19 0 0 1 65.14 -68.98A1.40 1.40 0 0 0 66.00 -70.28L65.97 -100.14A1.40 1.40 0 0 0 64.47 -101.25A61.99 61.99 0 0 0 30.00 -86.87ZM105.87 -38.50L174.86 -38.53A1.42 1.42 0 0 0 175.99 -39.77A52.50 52.50 0 1 0 169.52 -22.99A1.40 1.40 0 0 0 168.56 -25.01L142.63 -30.36A1.90 1.90 0 0 0 141.36 -29.80A24.50 24.50 0 0 1 105.87 -38.50ZM103.63 -55.50A24.48 24.48 0 0 1 151.35 -55.50L103.63 -55.50ZM234.79 -25.01A230.66 230.66 0 0 1 210.89 -99.06A1.40 1.40 0 0 0 209.57 -100.00L179.13 -99.97A1.40 1.40 0 0 0 178.01 -98.40A229.36 229.36 0 0 0 216.55 -0.40A1.40 1.40 0 0 0 217.52 0.00L252.32 -0.03A1.40 1.40 0 0 0 253.20 -0.60A229.34 229.34 0 0 0 291.57 -98.68A1.40 1.40 0 0 0 290.17 -100.00L259.73 -99.97A1.40 1.40 0 0 0 258.61 -98.80A229.72 229.72 0 0 1 234.79 -25.01Z";

/** Assinatura horizontal: o nome entra a 1/3 da altura do símbolo, 1,42x menor. */
export const LOCKUP_VIEWBOX = "-86 -86 549 172";
export const LOCKUP_WORDMARK_TRANSFORM = "translate(127 -60.5) scale(1.1524) translate(0 102.5)";
