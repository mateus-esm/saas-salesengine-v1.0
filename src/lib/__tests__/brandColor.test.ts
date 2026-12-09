import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { contrastRatio, hslToRgb } from "../contrast";
import { REV_ORANGE, GRAPHITE, resolvePrimary, foregroundFor } from "../brandColor";

// Sprint 19 · Rev 2 — a cor de nicho gravada no banco ainda é o laranja Solo
// antigo (28 100% 50%). O front traduz, sem migração: quem não escolheu uma cor
// própria passa a ver o Laranja Rev.
describe("brandColor", () => {
  it("o laranja Solo legado vira o Laranja Rev", () => {
    expect(resolvePrimary("28 100% 50%")).toBe(REV_ORANGE);
    expect(resolvePrimary("  28 100% 50% ")).toBe(REV_ORANGE);
  });
  it("sem cor, Laranja Rev", () => {
    expect(resolvePrimary("")).toBe(REV_ORANGE);
    expect(resolvePrimary(undefined)).toBe(REV_ORANGE);
    expect(resolvePrimary(null)).toBe(REV_ORANGE);
  });
  it("cor própria de nicho é respeitada", () => {
    expect(resolvePrimary("221 83% 40%")).toBe("221 83% 40%");
  });
  it("Laranja Rev é exatamente #FF481E", () => {
    expect(hslToRgb(REV_ORANGE).map(Math.round)).toEqual([0xff, 0x48, 0x1e]);
  });

  it("todo laranja Rev do index.css é o mesmo token", () => {
    const css = readFileSync("src/index.css", "utf8");
    for (const v of ["primary", "ring", "rev-orange", "solo-orange", "sidebar-primary"]) {
      for (const m of css.matchAll(new RegExp(`--${v}:\\s*([^;]+);`, "g"))) {
        expect(m[1].trim()).toBe(REV_ORANGE);
      }
    }
  });
  it("texto sobre o Laranja Rev é grafite e passa 4.5:1", () => {
    expect(foregroundFor(REV_ORANGE)).toBe(GRAPHITE);
    expect(contrastRatio(REV_ORANGE, GRAPHITE)).toBeGreaterThanOrEqual(4.5);
  });
  it("cor escura de nicho recebe texto branco", () => {
    expect(foregroundFor("221 83% 40%")).toBe("0 0% 100%");
  });
  it("grafite só é usado quando passa 4.5:1; senão, preto", () => {
    for (let h = 0; h < 360; h += 10)
      for (let l = 0; l <= 100; l += 2) {
        const bg = `${h} 100% ${l}%`;
        expect(contrastRatio(bg, foregroundFor(bg))).toBeGreaterThanOrEqual(4.5);
      }
  });
});
