import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { BRAND } from "@/config/brand";

/**
 * Sprint 8.2 — o nome antigo não volta.
 *
 * "Sales Engine" era o nome interno de engenharia e tinha vazado para texto que
 * o cliente lê: a tooltip do card do CRM, o parágrafo de abertura da proposta
 * pública, e a lista de entregas da implantação — o texto que ele literalmente
 * aceita ao clicar em "Aceitar proposta".
 *
 * Trocar os literais uma vez não resolve: daqui a dois sprints alguém copia um
 * componente antigo e o nome volta sem ninguém notar. Este guarda é o que
 * impede isso, no mesmo molde do no-provider-branding.test.ts.
 */

const ALLOWLIST: string[] = [
  // Nada por enquanto. Se algum dia precisar entrar aqui, escreva o porquê.
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((f) => join(dir, f).replace(/\\/g, "/"))
    .filter((f) => /\.(ts|tsx)$/.test(f))
    // Este próprio arquivo cita o nome antigo para explicar o que proíbe.
    .filter((f) => !f.startsWith("src/__tests__/"));
}

describe("marca", () => {
  it('"Sales Engine" não aparece em nenhuma fonte de src/', () => {
    const offenders = sourceFiles("src").filter(
      (f) => !ALLOWLIST.includes(f) && /sales\s*engine/i.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
    // Reads every file of src/: with the whole suite in parallel it passes the
    // 5 s default and fails for the clock, not for the brand.
  }, 30_000);

  it("produto e empresa são nomes diferentes", () => {
    // Colapsar os dois quebraria a nota fiscal: quem fatura é a Solo Ventures,
    // o que o cliente usa é o Rev.
    expect(BRAND.product).not.toBe(BRAND.company);
    expect(BRAND.product).toBe("Rev");
    expect(BRAND.copilot).toBe("Rev Copilot");
    expect(BRAND.company).toBe("Solo Ventures");
    expect(BRAND.tagline).toBe("Seu motor de receita");
  });

  it("o laranja da marca é o mesmo --primary do app", () => {
    // Sprint 19 · Rev 2 — Laranja Rev #FF481E = hsl(11.2 100% 55.9%) em
    // src/index.css. Se alguém mudar o token e esquecer o e-mail, o e-mail
    // passa a chegar com uma cor que não é a do produto.
    const css = readFileSync("src/index.css", "utf8");
    expect(css).toMatch(/--primary:\s*11\.2\s+100%\s+55\.9%/);
    expect(BRAND.color.toUpperCase()).toBe("#FF481E");
    expect(BRAND.graphite.toUpperCase()).toBe("#141414");
  });

  it("o servidor fala o mesmo nome e a mesma cor do app", () => {
    const server = readFileSync("supabase/functions/_shared/brand.ts", "utf8");
    expect(server).toContain(`product: "${BRAND.product}"`);
    expect(server).toContain(`color: "${BRAND.color}"`);
    expect(server).toContain(`tagline: "${BRAND.tagline}"`);
  });

  it("o nome antigo do produto não volta (Solo Rev, Solo API, Solo AI, Copiloto)", () => {
    // Sprint 19 · Rev 2 — o produto é só Rev. O canal próprio de WhatsApp é a
    // Rev API, o agente é o Rev Copilot ("Copilot" também em português, como
    // na IDV). Identificadores internos (solo_instance_id, a rota /copiloto)
    // ficam: não são texto, e mudá-los quebraria dados e links.
    const OLD = /Solo\s+(Rev|API|AI|SaaS)\b|\bCopiloto\b/;
    const offenders = sourceFiles("src").filter((f) => OLD.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  }, 30_000);

  it("o degradê da Solo não entra no produto", () => {
    // IDV Rev 2: "O degradê não entra no produto" — só campanhas e eventos.
    const offenders = sourceFiles("src").filter((f) =>
      /gradient-solo|text-gradient-solo/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  }, 30_000);
});
