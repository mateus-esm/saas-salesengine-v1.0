import { useTheme } from "next-themes";
import { BRAND } from "@/config/brand";
// Web component oficial da IDV (sem dependências). Define <rev-presence>.
import "@/lib/brand/rev-presence.js";
import type { CopilotState } from "./copilotState";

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
