import { cn } from "@/lib/utils";
import { SYMBOL_PATHS, SYMBOL_PATHS_SMALL, SYMBOL_STROKE, SYMBOL_STROKE_SMALL } from "./paths";

export type Chamber = "human" | "copilot" | "automation";

interface RevSymbolProps {
  /** Lado em px. Abaixo de 32 px usa o corte pequeno da IDV. */
  size?: number;
  className?: string;
  /** Rótulo acessível; sem ele o símbolo é decorativo. */
  title?: string;
  /**
   * "Quem conduz" (IDV §1): a câmara acesa mostra quem conduz o negócio.
   * Copilot = laranja; humano ("Sua vez") = branco/grafite; automação = cinza.
   * Sem `lead`, é a marca: as três câmaras em laranja.
   */
  lead?: Chamber;
}

// Ordem das câmaras nos paths: 0 = humano, 1 = Copilot, 2 = automação
// (mesma convenção do rev-presence.js).
const ORDER: Chamber[] = ["human", "copilot", "automation"];

/** O símbolo do Rev, parado e sem olhos: é a marca. */
export function RevSymbol({ size = 24, className, title, lead }: RevSymbolProps) {
  const small = size < 32;
  const paths = small ? SYMBOL_PATHS_SMALL : SYMBOL_PATHS;
  const stroke = small ? SYMBOL_STROKE_SMALL : SYMBOL_STROKE;
  const fillFor = (i: number) => {
    if (!lead) return "hsl(var(--rev-orange))";
    const c = ORDER[i];
    if (c !== lead) return "hsl(var(--rev-automation))";
    return c === "copilot" ? "hsl(var(--rev-orange))" : c === "human" ? "hsl(var(--foreground))" : "hsl(var(--rev-automation-2))";
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="-86 -86 172 172"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      data-lead={lead}
    >
      {paths.map((d, i) => (
        <path key={i} d={d} fill={fillFor(i)} stroke={fillFor(i)} strokeWidth={stroke} strokeLinejoin="round" />
      ))}
    </svg>
  );
}
