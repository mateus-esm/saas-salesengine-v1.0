import { describe, it, expect } from "vitest";
import { forcedThemeFor } from "../routeTheme";

// Sprint 19 · Rev 2 — IDV: "claro, para documentos e propostas". O que o
// cliente final abre por link (proposta, relatório, formulário, discovery,
// páginas legais) é sempre claro; o app segue a preferência (padrão escuro).
describe("forcedThemeFor", () => {
  it.each([
    "/proposta/ABC123",
    "/sales-engine/ABC123",
    "/relatorio/tok",
    "/f/tok",
    "/discovery/tok",
    "/privacidade",
    "/termos",
    "/exclusao-de-dados",
  ])("%s é documento: claro", (p) => {
    expect(forcedThemeFor(p)).toBe("light");
  });

  it.each(["/", "/login", "/home", "/crm", "/chat", "/propostas-internas", "/termosx"])(
    "%s segue a preferência",
    (p) => {
      expect(forcedThemeFor(p)).toBeUndefined();
    },
  );
});
