// Sprint 19 · Rev 2 — estados do Rev Copilot (sem React, para o fast refresh).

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

