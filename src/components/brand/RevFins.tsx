import { cn } from "@/lib/utils";

interface RevFinsProps {
  className?: string;
  size?: "sm" | "lg";
  /** Texto para leitores de tela; as aletas sozinhas não dizem nada. */
  label?: string;
}

/**
 * Aletas (IDV §6): pistões em ordem de ignição. Só quando algo está
 * acontecendo — Copilot trabalhando, carregamento. Nunca de enfeite.
 * Com movimento reduzido, ficam paradas (CSS em index.css).
 */
export function RevFins({ className, size = "sm", label }: RevFinsProps) {
  return (
    <span
      className={cn("rev-fins", className)}
      data-size={size}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
