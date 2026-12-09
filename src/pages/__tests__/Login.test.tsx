// Sprint 19 · Rev 2 — a porta de entrada (rev.soloventures.com.br) fala a marca.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  tenant: { id: "default", name: "Rev", description: "Seu motor de receita", primaryColor: "11.2 100% 55.9%" },
  signIn: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ signIn: mocks.signIn, user: null }) }));
vi.mock("@/contexts/TenantContext", () => ({ useTenant: () => ({ tenant: mocks.tenant }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import Login from "../Login";

const renderLogin = () => render(<MemoryRouter><Login /></MemoryRouter>);

describe("Login · Rev 2", () => {
  beforeEach(() => {
    mocks.tenant = { id: "default", name: "Rev", description: "Seu motor de receita", primaryColor: "11.2 100% 55.9%" };
    mocks.signIn.mockReset();
  });

  it("mostra a promessa, o slogan, o logo e a assinatura da Solo", () => {
    const { getByText, getAllByRole, getAllByAltText, container } = renderLogin();
    expect(getByText("Seu motor de receita")).toBeTruthy();
    expect(getByText("Times. Agentes. Automações. Um só motor de receita.")).toBeTruthy();
    expect(getAllByRole("img", { name: "Rev" }).length).toBeGreaterThan(0);
    expect(getAllByAltText("Solo Ventures").length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/Portal/);
    expect(container.textContent).not.toContain(["Solo", "Rev"].join(" "));
  });

  it("o Copilot acelera enquanto o login é feito", async () => {
    let finish!: (v: { error: null }) => void;
    mocks.signIn.mockReturnValue(new Promise((r) => (finish = r)));
    const { container, getByLabelText, getByRole } = renderLogin();
    expect(container.querySelector("rev-presence")!.getAttribute("state")).toBe("idle");
    fireEvent.change(getByLabelText("E-mail"), { target: { value: "a@b.com" } });
    fireEvent.change(getByLabelText("Senha"), { target: { value: "12345678" } });
    fireEvent.click(getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(container.querySelector("rev-presence")!.getAttribute("state")).toBe("working"));
    finish({ error: null });
  });

  it("num nicho, o nome do ambiente aparece sem trocar a marca", () => {
    mocks.tenant = { id: "solon", name: "Solon", description: "Máquina de Vendas para Energia Solar", primaryColor: "11.2 100% 55.9%" };
    const { getByText, getAllByRole } = renderLogin();
    expect(getByText("Ambiente Solon")).toBeTruthy();
    expect(getAllByRole("img", { name: "Rev" }).length).toBeGreaterThan(0);
  });
});
