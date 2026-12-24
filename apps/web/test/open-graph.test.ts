import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB_ROOT = fileURLToPath(new URL("..", import.meta.url));
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Imagem pesada pode ficar sem prévia nos aplicativos de mensagem. */
const MAX_IMAGE_BYTES = 300 * 1024;

function readMetaTags(html: string): ReadonlyMap<string, string> {
  const tags = html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"/g);
  return new Map([...tags].map((match) => [match[1] ?? "", match[2] ?? ""]));
}

describe("prévia de compartilhamento no site gerado", () => {
  let outDir = "";
  let meta: ReadonlyMap<string, string> = new Map();

  beforeAll(async () => {
    outDir = fs.mkdtempSync(path.join(os.tmpdir(), "audita-og-"));
    await build({
      root: WEB_ROOT,
      configFile: path.join(WEB_ROOT, "vite.config.ts"),
      logLevel: "silent",
      build: { outDir, emptyOutDir: true },
    });
    meta = readMetaTags(fs.readFileSync(path.join(outDir, "index.html"), "utf8"));
  }, 60_000);

  afterAll(() => {
    if (outDir !== "") {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });

  it.each([
    ["og:type", "website"],
    ["og:url", "https://auditareforma.com.br/"],
    ["og:image", "https://auditareforma.com.br/og.png"],
    ["og:image:type", "image/png"],
    ["og:image:width", "1200"],
    ["og:image:height", "630"],
    ["twitter:card", "summary_large_image"],
    ["twitter:image", "https://auditareforma.com.br/og.png"],
  ])("traz %s", (name, content) => {
    expect(meta.get(name)).toBe(content);
  });

  it.each(["og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description"])(
    "traz %s preenchida",
    (name) => {
      expect(meta.get(name)).toMatch(/\S/);
    },
  );

  it("cita NF-e e NFS-e em todos os textos, sem prometer o Simples Nacional", () => {
    const html = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
    const descriptions = ["description", "og:description", "twitter:description"].map(
      (name) => meta.get(name) ?? "",
    );
    const imageText = meta.get("og:image:alt") ?? "";

    for (const text of [title, imageText, ...descriptions]) {
      expect(text).toMatch(/\bNF-e\b/);
      expect(text).toMatch(/\bNFS-e\b/);
      expect(text).not.toMatch(/Simples|MEI|percentual/i);
    }
    for (const text of descriptions) {
      expect(text).toContain("NFS-e nacional do regime regular");
    }
    expect(meta.get("og:title")).toBe(title);
    expect(meta.get("twitter:title")).toBe(title);
    expect(meta.get("twitter:image:alt")).toBe(imageText);
    // Ao voltar de Novidades, a página repõe o mesmo título.
    const newsView = fs.readFileSync(path.join(WEB_ROOT, "src/use-news-view.ts"), "utf8");
    expect(newsView).toContain(`HOME_TITLE = "${title}"`);
  });

  it("descreve a imagem com a frase que está nela", () => {
    const drawing = fs.readFileSync(path.join(WEB_ROOT, "og-image.html"), "utf8");
    const phrase = /<p>(.*?)<\/p>/.exec(drawing)?.[1]?.replace(/<br \/>/g, " ") ?? "";

    expect(phrase).toMatch(/\S/);
    expect(meta.get("og:image:alt")?.toLowerCase()).toBe(`audita reforma: ${phrase.toLowerCase()}`);
  });

  it("publica a imagem na raiz, em PNG, com o tamanho declarado e peso aceitável", () => {
    const image = fs.readFileSync(path.join(outDir, "og.png"));

    expect(image.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(String(image.readUInt32BE(16))).toBe(meta.get("og:image:width"));
    expect(String(image.readUInt32BE(20))).toBe(meta.get("og:image:height"));
    expect(image.length).toBeLessThanOrEqual(MAX_IMAGE_BYTES);
  });

  it("não publica o desenho de origem da imagem", () => {
    expect(fs.existsSync(path.join(outDir, "og-image.html"))).toBe(false);
  });
});
