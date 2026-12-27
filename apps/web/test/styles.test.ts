import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const STYLES_DIR = path.join(SRC, "styles");

type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

const BLACK: Rgba = [0, 0, 0, 1];
const WHITE: Rgba = [255, 255, 255, 1];

function readCss(file: string): string {
  return fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
}

const styleFiles = fs.readdirSync(STYLES_DIR).filter((name) => name.endsWith(".css"));
const entryCss = readCss(path.join(SRC, "styles.css"));
const allCss = [entryCss, ...styleFiles.map((name) => readCss(path.join(STYLES_DIR, name)))].join("\n");

function parseColor(value: string): Rgba {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (hex) {
    return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 1];
  }
  const rgba = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(value);
  if (rgba) {
    return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4])];
  }
  throw new Error(`Cor não reconhecida: ${value}`);
}

function token(name: string): Rgba {
  const match = new RegExp(`--${name}:\\s*([^;]+);`).exec(allCss);
  if (!match) {
    throw new Error(`Variável --${name} não encontrada no CSS.`);
  }
  return parseColor(match[1]!.trim());
}

/** Cor resultante de uma camada translúcida sobre um fundo opaco. */
function over(layer: Rgba, background: Rgba): Rgba {
  const mix = (index: 0 | 1 | 2) => layer[index] * layer[3] + background[index] * (1 - layer[3]);
  return [mix(0), mix(1), mix(2), 1];
}

function luminance(color: Rgba): number {
  const channel = (value: number) => {
    const scaled = value / 255;
    return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
}

function contrast(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe("@audita-reforma/web — contraste AA e estilos locais", () => {
  it("calcula o contraste conforme a WCAG", () => {
    expect(contrast(BLACK, WHITE)).toBeCloseTo(21, 5);
    expect(contrast(WHITE, WHITE)).toBe(1);
  });

  it.each([
    ["text-primary", "bg-surface"],
    ["text-primary", "bg-page"],
    ["text-primary", "blue-soft"],
    ["text-primary", "gold-soft"],
    ["text-primary", "ok-bg"],
    ["text-primary", "div-bg"],
    ["text-primary", "warn-bg"],
    ["text-primary", "err-bg"],
    ["text-secondary", "bg-surface"],
    ["text-secondary", "bg-page"],
    ["text-secondary", "bg-subtle"],
    ["text-secondary", "blue-soft"],
    ["navy", "bg-surface"],
    ["navy", "bg-page"],
    ["navy", "blue-soft"],
    ["navy", "gold-soft"],
    ["navy", "blue-tint"],
    ["navy", "blue-tint-hover"],
    ["blue", "bg-surface"],
    ["blue", "bg-page"],
    ["blue", "blue-tint"],
    ["blue", "warn-bg"],
    ["blue-hover", "bg-surface"],
    ["blue-hover", "warn-bg"],
    ["on-navy", "navy"],
    ["on-navy", "navy-hover"],
    ["on-navy", "navy-light"],
    ["on-navy-soft", "navy"],
    ["on-navy-soft", "navy-light"],
    ["gold", "navy"],
    ["gold", "navy-light"],
    ["ok-fg", "ok-bg"],
    ["div-fg", "div-bg"],
    ["div-fg", "bg-surface"],
    ["warn-fg", "warn-bg"],
    ["err-fg", "err-bg"],
    ["on-navy", "ok-solid"],
    ["on-navy", "div-solid"],
    ["on-navy", "warn-solid"],
    ["on-navy", "err-solid"],
    ["on-navy", "text-secondary"],
  ])("texto %s sobre %s tem pelo menos 4,5:1", (text, background) => {
    expect(contrast(token(text), token(background))).toBeGreaterThanOrEqual(4.5);
  });

  // O vidro deixa passar o que está atrás. Pior caso da barra: página branca. Pior caso da área de
  // envio: o azul mais escuro da marca.
  it("mantém 4,5:1 na barra de vidro e na área de envio, no pior fundo possível", () => {
    const bar = over(token("glass-navy"), WHITE);
    expect(contrast(token("on-navy"), bar)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token("gold"), bar)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token("on-navy"), over(token("glass-chip"), bar))).toBeGreaterThanOrEqual(4.5);

    const upload = over(token("glass-light"), token("navy-deep"));
    expect(contrast(token("text-secondary"), upload)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token("navy"), upload)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["focus-ring", "bg-surface"],
    ["focus-ring", "bg-page"],
    ["focus-ring", "bg-subtle"],
    ["border-dashed", "bg-surface"],
  ])("contorno %s sobre %s tem pelo menos 3:1", (outline, background) => {
    expect(contrast(token(outline), token(background))).toBeGreaterThanOrEqual(3);
  });

  it("não carrega fonte, imagem nem folha de estilo externa", () => {
    expect(allCss).not.toMatch(/url\(/i);
    expect(allCss).not.toMatch(/@font-face/i);
    expect(allCss).not.toMatch(/https?:|data:|["'(]\/\//i);

    const imports = [...allCss.matchAll(/@import\s+([^;]+);/g)].map((match) => match[1]);
    expect([...imports].sort()).toEqual(styleFiles.map((name) => `"./styles/${name}"`).sort());
  });

  it("só usa variáveis que existem", () => {
    const defined = new Set([...allCss.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
    const missing = [...allCss.matchAll(/var\((--[\w-]+)/g)]
      .map((match) => match[1])
      .filter((name) => !defined.has(name));
    expect(missing).toEqual([]);
  });

  it("respeita quem pede menos movimento ou menos transparência", () => {
    expect(allCss).toContain("prefers-reduced-motion: reduce");
    expect(allCss).toContain("prefers-reduced-transparency: reduce");
  });
});
