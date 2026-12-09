// Sprint 19 · Rev 2 — o e-mail fala a marca nova e respeita o contraste.
// Branco sobre o Laranja Rev dá só 3,4:1 (IDV: "texto grafite sobre laranja").
import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { BRAND } from "./brand.ts";
import { foregroundOn, renderEmail } from "./email-templates.ts";

const base = {
  severity: "info" as const,
  title: "Seu ambiente está no ar",
  body: "Tudo pronto.",
  brandName: BRAND.product,
  actionUrl: "https://rev.soloventures.com.br/home",
};

Deno.test("texto sobre o Laranja Rev é grafite, nunca branco", () => {
  assertEquals(foregroundOn(BRAND.color), BRAND.graphite);
  const { html } = renderEmail(base);
  assertStringIncludes(html, `background:${BRAND.color};color:${BRAND.graphite}`);
  assert(!html.includes(`background:${BRAND.color};color:#ffffff`));
});

Deno.test("cor de nicho escura mantém texto branco", () => {
  assertEquals(foregroundOn("#1E3A8A"), "#ffffff");
  const { html } = renderEmail({ ...base, brandColor: "#1E3A8A" });
  assertStringIncludes(html, "background:#1E3A8A;color:#ffffff");
});

Deno.test("sem white-label o rodapé diz 'powered by' a empresa", () => {
  const { html } = renderEmail(base);
  assertStringIncludes(html, `${BRAND.product} · powered by ${BRAND.company}`);
});
