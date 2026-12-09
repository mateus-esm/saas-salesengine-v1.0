import { useTheme } from "next-themes";
import { BRAND } from "@/config/brand";
// Web component oficial da IDV (sem dependências). Define <rev-presence>.
import "@/lib/brand/rev-presence.js";

/**
 * Estados do Rev Copilot (IDV §5 e §8). Cada um tem um significado operacional:
 * a animação nunca finge atividade.
 *   rest      marca parada, sem olhos
 *   idle      pronto (não implica execução)
 *   working   Acelerando — trabalho efetivamente em execução
 *   analyzing lendo contexto
 *   listening voz ativa
 *   waiting   Sua vez — decisão humana necessária
 *   winning   Fechou — resultado concluído
 *   off       Copilot desligado (automações seguem)
 */
export type CopilotState =
  | "rest" | "idle" | "working" | "analyzing" | "listening" | "waiting" | "winning" | "off";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "rev-presence": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        state?: string;
        size?: string | number;
        theme?: "dark" | "light";
        label?: string;
      };
    }
  }
}

/** O estado a mostrar, a partir do que o sistema sabe de fato. */
export function copilotStateFor(s: {
  enabled: boolean;
  working?: boolean;
  analyzing?: boolean;
  waitingHuman?: boolean;
  won?: boolean;
}): CopilotState {
  if (!s.enabled) return "off";
  if (s.working) return "working";
  if (s.analyzing) return "analyzing";
  if (s.won) return "winning";
  if (s.waitingHuman) return "waiting";
  return "idle";
}

interface RevPresenceProps {
  state?: CopilotState;
  size?: number;
  /** Força o tom; por padrão segue o tema do app. */
  theme?: "dark" | "light";
  label?: string;
  className?: string;
}

/** O Rev Copilot: o símbolo acordado, com olhos e movimento. */
export function RevPresence({ state = "idle", size = 40, theme, label = BRAND.copilot, className }: RevPresenceProps) {
  const { resolvedTheme } = useTheme();
  const tone = theme ?? (resolvedTheme === "light" ? "light" : "dark");
  return <rev-presence state={state} size={String(size)} theme={tone} label={label} className={className} />;
}
