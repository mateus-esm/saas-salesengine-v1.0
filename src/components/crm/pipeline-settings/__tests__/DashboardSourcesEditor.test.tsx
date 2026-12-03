import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DashboardSourcesEditor } from "../DashboardSourcesEditor";
import type { Pipeline } from "@/types/pipelines";

const rpc = vi.hoisted(() => vi.fn().mockResolvedValue({ error: null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/useCustomTables", () => ({
  useCustomTables: () => ({ tables: [{ id: "docs", name: "Propostas", actions: [{ id: "sent", label: "Enviar proposta" }] }] }),
}));
afterEach(() => { cleanup(); rpc.mockClear(); });
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => {};
});

it("carrega a fonte salva e grava só o indicador escolhido pelo ID estável do botão", async () => {
  const pipeline = {
    id: "pipeline", custom_fields_schema: [],
    dashboard_sources: { proposal_sent: { kind: "manual" } },
  } as unknown as Pipeline;
  render(<QueryClientProvider client={new QueryClient()}><DashboardSourcesEditor pipeline={pipeline} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Indicador"), { target: { value: "proposal_sent" } });
  const source = screen.getByRole("button", { name: "Fonte do indicador · Registro manual · Proposta enviada" });
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(source);
  fireEvent.click(await screen.findByRole("option", { name: "Propostas · Enviar proposta" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar fonte" }));
  await waitFor(() => expect(rpc).toHaveBeenCalledWith("crm_set_dashboard_source", {
    p_pipeline_id: "pipeline", p_metric: "proposal_sent", p_rule: { kind: "action", table: "docs", action: "sent" },
  }));
});
