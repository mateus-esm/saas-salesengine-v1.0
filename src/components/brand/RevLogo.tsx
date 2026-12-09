import { cn } from "@/lib/utils";
import { BRAND } from "@/config/brand";
import { LOCKUP_VIEWBOX, LOCKUP_WORDMARK_TRANSFORM, SYMBOL_PATHS, SYMBOL_STROKE, WORDMARK_PATH } from "./paths";

interface RevLogoProps {
  /** Controle a altura pela classe (ex.: "h-7"); a largura segue a proporção. */
  className?: string;
  /** symbol+nome (padrão) ou só o nome. */
  variant?: "lockup" | "wordmark";
  /**
   * O nome segue `currentColor` (branco no escuro, grafite no claro); o símbolo
   * é sempre Laranja Rev. "mono" pinta tudo em currentColor (gravação, uma cor).
   */
  tone?: "brand" | "mono";
}

/** A assinatura horizontal do Rev: símbolo + nome "rev" desenhado. */
export function RevLogo({ className, variant = "lockup", tone = "brand" }: RevLogoProps) {
  const symbolFill = tone === "mono" ? "currentColor" : "hsl(var(--rev-orange))";
  if (variant === "wordmark") {
    return (
      <svg viewBox="0 -102.5 291.57 105" className={cn("h-6 w-auto text-foreground", className)} role="img" aria-label={BRAND.product}>
        <path d={WORDMARK_PATH} fill="currentColor" fillRule="evenodd" />
      </svg>
    );
  }
  return (
    <svg viewBox={LOCKUP_VIEWBOX} className={cn("h-7 w-auto text-foreground", className)} role="img" aria-label={BRAND.product}>
      <g>
        {SYMBOL_PATHS.map((d, i) => (
          <path key={i} d={d} fill={symbolFill} stroke={symbolFill} strokeWidth={SYMBOL_STROKE} strokeLinejoin="round" />
        ))}
      </g>
      <g transform={LOCKUP_WORDMARK_TRANSFORM}>
        <path d={WORDMARK_PATH} fill="currentColor" fillRule="evenodd" />
      </g>
    </svg>
  );
}
