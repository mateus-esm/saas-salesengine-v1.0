// Sprint 19 · Rev 2 — a cor do nicho no e-mail.
// niches.primary_color guarda o token do front ("28 100% 50%"), não um hex:
// colado direto em `background:` era CSS inválido e a faixa sumia.
import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { BRAND, emailColor } from "./brand.ts";

Deno.test("token legado do laranja Solo vira o Laranja Rev", () => {
  assertEquals(emailColor("28 100% 50%"), BRAND.color);
});

Deno.test("token HSL de nicho vira hex", () => {
  assertEquals(emailColor("221 83% 40%"), "#1147BB");
  assertEquals(emailColor("11.2 100% 55.9%"), "#FF481E");
});

Deno.test("hex passa como está; vazio ou inválido cai na marca", () => {
  assertEquals(emailColor("#1E3A8A"), "#1E3A8A");
  assertEquals(emailColor(null), BRAND.color);
  assertEquals(emailColor(""), BRAND.color);
  assertEquals(emailColor("azul"), BRAND.color);
});
