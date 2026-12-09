import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { RevLogo } from "../RevLogo";
import { RevSymbol } from "../RevSymbol";
import { RevFins } from "../RevFins";
import { RevPresence } from "../RevPresence";
import { copilotStateFor } from "../copilotState";
import { PoweredBySolo } from "../PoweredBySolo";

describe("Rev 2 · componentes da marca", () => {
  it("o logo é o desenho oficial, com nome acessível 'Rev'", () => {
    const { getByRole } = render(<RevLogo />);
    const svg = getByRole("img", { name: "Rev" });
    expect(svg.getAttribute("viewBox")).toBe("-86 -86 549 172");
    // símbolo (3 câmaras) + nome
    expect(svg.querySelectorAll("path")).toHaveLength(4);
  });

  it("o símbolo usa o corte pequeno abaixo de 32 px", () => {
    const big = render(<RevSymbol size={40} />).container.querySelector("path")!;
    const small = render(<RevSymbol size={16} />).container.querySelector("path")!;
    expect(big.getAttribute("stroke-width")).toBe("5.6");
    expect(small.getAttribute("stroke-width")).toBe("8");
  });

  it("'quem conduz' acende só a câmara de quem conduz", () => {
    const { container } = render(<RevSymbol lead="copilot" />);
    const fills = [...container.querySelectorAll("path")].map((p) => p.getAttribute("fill"));
    expect(fills[1]).toBe("hsl(var(--rev-orange))");
    expect(fills[0]).toBe("hsl(var(--rev-automation))");
    expect(fills[2]).toBe("hsl(var(--rev-automation))");
  });

  it("as aletas têm quatro pistões e anunciam o que acontece", () => {
    const { getByRole } = render(<RevFins label="Copilot trabalhando" />);
    const fins = getByRole("status", { name: "Copilot trabalhando" });
    expect(fins.querySelectorAll("i")).toHaveLength(4);
  });

  it("o Copilot é o <rev-presence> com o estado pedido", () => {
    const { container, rerender } = render(<RevPresence state="working" size={40} />);
    const el = container.querySelector("rev-presence")!;
    expect(el).not.toBeNull();
    expect(el.getAttribute("state")).toBe("working");
    expect(el.getAttribute("size")).toBe("40");
    expect(el.getAttribute("label")).toBe("Rev Copilot");
    rerender(<RevPresence state="waiting" size={40} />);
    expect(container.querySelector("rev-presence")!.getAttribute("state")).toBe("waiting");
  });

  it("o estado do Copilot segue o trabalho real (IDV §8)", () => {
    expect(copilotStateFor({ enabled: false })).toBe("off");
    expect(copilotStateFor({ enabled: true })).toBe("idle");
    expect(copilotStateFor({ enabled: true, working: true })).toBe("working");
    expect(copilotStateFor({ enabled: true, waitingHuman: true })).toBe("waiting");
    // trabalhar vence esperar: o rotor gira enquanto ele de fato executa
    expect(copilotStateFor({ enabled: true, working: true, waitingHuman: true })).toBe("working");
    expect(copilotStateFor({ enabled: true, won: true })).toBe("winning");
  });

  it("powered by Solo Ventures", () => {
    const { getByText, getByAltText } = render(<PoweredBySolo />);
    expect(getByText(/powered by/i)).toBeTruthy();
    expect(getByAltText("Solo Ventures")).toBeTruthy();
  });
});
