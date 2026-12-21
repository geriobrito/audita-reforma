import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CoreError,
  XmlParseError,
  XmlSecurityError,
  auditNfeXml,
  parseNfeXml,
  parseXmlStrict,
} from "../src/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VALID_XML = fs.readFileSync(
  path.resolve(__dirname, "../../../fixtures/nfe-valida.xml"),
  "utf8",
);

/** PRNG determinístico (Mulberry32) para fuzzing reproduzível no CI. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("@audita-reforma/core — robustez adversarial e fuzzing determinístico do parser", () => {
  it("bloqueia XXE, DTD, Billion Laughs e entidades desconhecidas com XmlSecurityError", () => {
    const vectors = [
      '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><NFe>&xxe;</NFe>',
      '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><NFe>&lol2;</NFe>',
      '<?xml version="1.0"?><!DOCTYPE NFe PUBLIC "-//W3C//DTD XHTML 1.0//EN" "http://evil.invalid/dtd"><NFe/>',
      "<NFe><infNFe>&entidadeNaoDefinida;</infNFe></NFe>",
      "<NFe><infNFe>&#0;</infNFe></NFe>",
      "<NFe><infNFe>&#xD800;</infNFe></NFe>",
    ];

    for (const payload of vectors) {
      expect(() => parseXmlStrict(payload)).toThrow(XmlSecurityError);
      expect(() => auditNfeXml(payload)).toThrow(XmlSecurityError);
    }
  });

  it("impõe limites explícitos de tamanho UTF-8, profundidade, nós e atributos", () => {
    const oversized = `<NFe>${"a".repeat(2048)}</NFe>`;
    expect(() => parseXmlStrict(oversized, { maxXmlBytes: 1024 })).toThrow(XmlSecurityError);

    const deep = "<a>".repeat(80) + "</a>".repeat(80);
    expect(() => parseXmlStrict(deep, { maxDepth: 64 })).toThrow(XmlSecurityError);

    const manyNodes = `<root>${"<x/>".repeat(300)}</root>`;
    expect(() => parseXmlStrict(manyNodes, { maxNodes: 200 })).toThrow(XmlSecurityError);

    const manyAttrs = `<root ${Array.from({ length: 70 }, (_, i) => `a${i}="1"`).join(" ")}/>`;
    expect(() => parseXmlStrict(manyAttrs, { maxAttributesPerElement: 64 })).toThrow(
      XmlSecurityError,
    );

    const withNullByte = "<NFe>\u0000</NFe>";
    expect(() => parseXmlStrict(withNullByte)).toThrow(XmlSecurityError);
  });

  it("rejeita XML truncado, tags não fechadas, valores absurdos e não vaza conteúdo fiscal no erro", () => {
    const canary = "SEGREDO_CLIENTE_CNPJ_99887766000155";
    const badPayloads = [
      "",
      "   ",
      "<NFe><infNFe>",
      "<NFe><infNFe></NFe>",
      `<NFe><infNFe><ide><mod>55</mod></ide><det nItem="1"><prod><xProd>${canary}</xProd></prod><imposto><IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>99999999999999999999999.99</vBC></gIBSCBS></IBSCBS></imposto></det></infNFe></NFe>`,
      `<NFe><infNFe><ide><mod>55</mod></ide><det nItem="1"><prod><xProd>${canary}</xProd></prod><imposto><IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>-100.00</vBC></gIBSCBS></IBSCBS></imposto></det></infNFe></NFe>`,
      `<NFe><infNFe><ide><mod>55</mod></ide><det nItem="1"><prod><xProd>${canary}</xProd></prod><imposto><IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>1e309</vBC></gIBSCBS></IBSCBS></imposto></det></infNFe></NFe>`,
      `<NFe><__proto__><constructor>${canary}</constructor></__proto__></NFe>`,
      `<NFe><infNFe><!-- ${canary} `,
      `<NFe><infNFe><![CDATA[${canary}`,
    ];

    for (const payload of badPayloads) {
      try {
        auditNfeXml(payload);
        expect.unreachable("entrada malformada deveria lançar CoreError");
      } catch (err) {
        expect(err).toBeInstanceOf(CoreError);
        expect((err as Error).message).not.toContain(canary);
      }
    }

    // Garante ausência de prototype pollution
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });

  it("resiste a 500 mutações adversariais determinísticas (seed fixa) sem crash não tratado", () => {
    const rng = createSeededRng(20261221);
    const mutations = [
      (s: string) => s.slice(0, Math.floor(rng() * s.length)),
      (s: string) => s.slice(Math.floor(rng() * Math.min(200, s.length))),
      (s: string) => {
        const idx = Math.floor(rng() * s.length);
        return s.slice(0, idx) + "<tagAberta>" + s.slice(idx);
      },
      (s: string) => {
        const idx = Math.floor(rng() * s.length);
        return s.slice(0, idx) + "&entidadeFalsa;" + s.slice(idx);
      },
      (s: string) => s.replace(/100\.00/, "99999999999999999999999.99"),
      (s: string) => s.replace(/0\.9000/, "150.0000"),
      (s: string) => s.replace(/<\/gCBS>/, ""),
      (s: string) => "<!DOCTYPE x>" + s,
      (s: string) => {
        const idx = Math.floor(rng() * s.length);
        return s.slice(0, idx) + "\u0000" + s.slice(idx);
      },
      (s: string) => {
        const start = Math.floor(rng() * s.length);
        const end = Math.min(s.length, start + Math.floor(rng() * 120));
        return s.slice(0, start) + s.slice(end);
      },
    ];

    let parsedOk = 0;
    let typedErrors = 0;

    for (let i = 0; i < 500; i += 1) {
      let mutated = VALID_XML;
      const steps = 1 + Math.floor(rng() * 3);
      for (let step = 0; step < steps; step += 1) {
        const mutator = mutations[Math.floor(rng() * mutations.length)]!;
        mutated = mutator(mutated);
      }

      try {
        const result = auditNfeXml(mutated);
        expect(result.coreVersion).toBeDefined();
        expect(Array.isArray(result.findings)).toBe(true);
        parsedOk += 1;
      } catch (err) {
        expect(err).toBeInstanceOf(CoreError);
        expect(err instanceof XmlParseError || err instanceof XmlSecurityError).toBe(true);
        typedErrors += 1;
      }
    }

    expect(parsedOk + typedErrors).toBe(500);
    expect(typedErrors).toBeGreaterThan(0);

    // Truncamento sistemático de todos os prefixos curtos
    for (let cut = 0; cut < 250; cut += 5) {
      expect(() => parseNfeXml(VALID_XML.slice(0, cut))).toThrow(CoreError);
    }
  });
});
