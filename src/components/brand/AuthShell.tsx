import type { ReactNode } from "react";
import { useTenant } from "@/contexts/TenantContext";
import { BRAND } from "@/config/brand";
import { RevLogo } from "./RevLogo";
import { RevPresence } from "./RevPresence";
import type { CopilotState } from "./copilotState";
import { RevFins } from "./RevFins";
import { PoweredBySolo } from "./PoweredBySolo";

interface AuthShellProps {
  /** Estado do Copilot no painel da marca: segue o que a tela está fazendo. */
  copilotState?: CopilotState;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Sprint 19 · Rev 2 — a porta de entrada do Rev (login, definir senha).
 *
 * Sempre na linha principal da marca, laranja e grafite, qualquer que seja o
 * tema escolhido no app: a classe `dark` aqui só vale dentro desta tela.
 * À esquerda, a promessa e o Copilot; à direita, o formulário. No celular,
 * empilha: logo, Copilot pequeno, formulário.
 */
export function AuthShell({ copilotState = "idle", title, description, children, footer }: AuthShellProps) {
  const { tenant } = useTenant();
  const niche = tenant.id !== "default" ? tenant.name : null;
  const working = copilotState === "working";

  return (
    <div className="dark">
      <div className="relative min-h-screen overflow-hidden bg-background text-foreground lg:grid lg:grid-cols-[1.15fr_1fr]">
        {/* Painel da marca */}
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[hsl(var(--rev-graphite))] p-12 lg:flex">
          <RevLogo className="h-9 self-start" />

          <div className="relative z-10 max-w-[25rem] xl:max-w-[30rem]">
            <h1 className="font-display text-5xl leading-[1.04] xl:text-6xl">{BRAND.tagline}</h1>
            <p className="mt-5 text-lg text-muted-foreground">{BRAND.slogan}</p>
          </div>

          <PoweredBySolo tone="dark" className="self-start text-sm [&_img]:h-3.5" />

          {/* O Copilot: acelera de verdade só enquanto o login acontece */}
          <div className="pointer-events-none absolute -right-28 top-1/2 flex -translate-y-1/2 items-center gap-6 xl:-right-20" aria-hidden>
            <RevFins size="lg" className={working ? "opacity-100" : "opacity-0 transition-opacity"} />
            <RevPresence state={copilotState} size={320} theme="dark" />
          </div>
        </aside>

        {/* Formulário */}
        <main className="flex min-h-screen flex-col items-center justify-center px-6 py-10 lg:min-h-0">
          <div className="w-full max-w-sm">
            <div className="mb-10 flex items-center justify-between lg:hidden">
              <RevLogo className="h-8" />
              <RevPresence state={copilotState} size={48} theme="dark" />
            </div>

            {niche && (
              <span className="mb-4 inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
                Ambiente {niche}
              </span>
            )}
            <h2 className="font-display text-3xl">{title}</h2>
            {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}

            <div className="mt-8">{children}</div>
            {footer && <div className="mt-8 text-center text-xs text-muted-foreground">{footer}</div>}

            <div className="mt-12 flex justify-center lg:hidden">
              <PoweredBySolo tone="dark" />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
