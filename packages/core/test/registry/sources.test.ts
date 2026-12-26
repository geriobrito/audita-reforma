import { describe, expect, it } from "vitest";
import { getManifest } from "@audita-reforma/dados";
import { DECISIONS } from "../../src/rules/registry/decisions.js";
import { SOURCES } from "../../src/rules/registry/sources.js";
import type { OfficialSource } from "../../src/rules/registry/types.js";

const entries: ReadonlyArray<readonly [string, OfficialSource]> = Object.entries(SOURCES);
/** Domínios oficiais em que uma fonte pode estar. */
const HOSTS = [
  "www.planalto.gov.br",
  "www.nfe.fazenda.gov.br",
  "normasinternet2.receita.fazenda.gov.br",
  "legis.senado.leg.br",
  "www.gov.br",
  "www.cgibs.gov.br",
];

describe("registro: fontes oficiais", () => {
  it.each(entries)("%s tem endereço oficial, ou o motivo de não ter", (_id, source) => {
    expect(source.title).toMatch(/\S/);
    expect(source.consultedAt).toMatch(/^2026-12-\d{2}$/);
    if ("url" in source) {
      const { protocol, host } = new URL(source.url);
      expect(protocol).toBe("https:");
      expect(HOSTS).toContain(host);
      if (source.sha256 !== null) {
        expect(source.sha256).toMatch(/^[0-9a-f]{64}$/);
      }
    } else if ("manifestId" in source) {
      const table = getManifest().entries.find(({ id }) => id === source.manifestId);
      expect(table?.documentVersion).toBe(source.version);
    } else {
      expect(source.urlGap.length).toBeGreaterThan(20);
    }
  });

  it("nenhum endereço se repete", () => {
    const urls = entries.flatMap(([, source]) => ("url" in source ? [source.url] : []));
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("só o acordo do STF fica sem endereço", () => {
    expect(entries.filter(([, source]) => "urlGap" in source).map(([id]) => id)).toEqual([
      "stfAgreement",
    ]);
  });

  it("toda decisão diz a pergunta, o que o código faz hoje e a resposta, se houver", () => {
    for (const { question, currentBehavior, decision, covers } of Object.values(DECISIONS)) {
      expect(question).toMatch(/\?/);
      expect(currentBehavior).toMatch(/\.$/);
      expect(covers.length).toBeGreaterThan(0);
      if (decision !== null) {
        expect(decision.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(decision.result).toMatch(/\.$/);
      }
    }
  });

  it("só a pergunta sobre o referendo do STF continua aberta", () => {
    const open = Object.entries(DECISIONS).filter(([, { decision }]) => decision === null);
    expect(open.map(([id]) => id)).toEqual(["G7"]);
  });
});
