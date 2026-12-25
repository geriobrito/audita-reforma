import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  NBS_LIST_ENTRIES,
  canonicalStringify,
  findClassTrib,
  findNbsList,
  getManifest,
  isNbsInList,
} from "../src/index.js";

const SHA256_HEX = /^[a-f0-9]{64}$/;
const LC_214 = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#";
const DATE = "2026-12-15";

const listOf = (classTrib: string) => findNbsList(classTrib, DATE)!;
const codesOf = (classTrib: string) => [
  ...new Set(listOf(classTrib).items.flatMap(({ nbs }) => nbs)),
];

describe("listas de NBS da LC 214/2025", () => {
  it("cada lista tem trecho da lei no manifesto, com âncora, contagem e hash", () => {
    const { legalExcerpts } = getManifest();
    expect(legalExcerpts.map(({ id }) => id)).toEqual(
      NBS_LIST_ENTRIES.map(({ sourceId }) => sourceId),
    );
    for (const [index, { items }] of NBS_LIST_ENTRIES.entries()) {
      const excerpt = legalExcerpts[index]!;
      expect(excerpt.sourceUrl.startsWith(LC_214)).toBe(true);
      expect(excerpt.sourceUrl.slice(LC_214.length)).toMatch(/^(?:anexo|art)\d+$/);
      expect(excerpt.excerptSha256).toMatch(SHA256_HEX);
      expect(excerpt.recordCount).toBe(items.length);
      expect(excerpt.datasetSha256).toBe(
        createHash("sha256").update(canonicalStringify(items), "utf8").digest("hex"),
      );
    }
  });

  it("cobre só os sete cClassTrib do levantamento, todos aceitos na NFS-e e do mesmo artigo", () => {
    const covered = NBS_LIST_ENTRIES.flatMap(({ classTribs }) => classTribs);
    expect(covered).toEqual(["200028", "200029", "200038", "200039", "200041", "200043", "200044"]);
    for (const { classTribs, article, annex } of NBS_LIST_ENTRIES) {
      for (const code of classTribs) {
        const entry = findClassTrib(code)!;
        expect(entry.documents.nfse, code).toBe(true);
        expect(
          entry.legalBasis.lc214Article?.toLowerCase().startsWith(article.toLowerCase()),
          code,
        ).toBe(true);
        if (annex !== null) {
          expect(entry.name, code).toContain(`(Anexo ${annex})`);
        }
      }
    }
  });

  it("só saúde e educação desportiva têm lista fechada", () => {
    const closed = NBS_LIST_ENTRIES.filter(({ coverage }) => coverage === "closed");
    expect(closed.flatMap(({ classTribs }) => classTribs)).toEqual(["200029", "200041"]);
    for (const { coverage, items, sourceId } of NBS_LIST_ENTRIES) {
      const isClosed = items.every(({ nbs }) => nbs.length > 0);
      expect(coverage, sourceId).toBe(isClosed ? "closed" : "partial");
    }
  });

  it("os itens sem NBS são os que a lei deixou sem código", () => {
    const withoutCode = (classTrib: string) =>
      listOf(classTrib)
        .items.filter(({ nbs }) => nbs.length === 0)
        .map(({ item }) => item);
    expect(withoutCode("200028")).toEqual(["9"]);
    expect(withoutCode("200038")).toEqual(["34"]);
    expect(withoutCode("200039")).toEqual(["49", "50", "51", "52", "53", "54"]);
    expect(withoutCode("200043")).toEqual(["1.6", "1.7", "1.10", "1.11", "1.12"]);
  });

  it("mantém a grafia da lei, só com códigos da NBS e texto", () => {
    for (const { items } of NBS_LIST_ENTRIES) {
      expect(new Set(items.map(({ item }) => item)).size).toBe(items.length);
      for (const { description, nbs } of items) {
        expect(description).toMatch(/\S/);
        expect(description).not.toContain("VETADO");
        for (const code of nbs) {
          expect(code).toMatch(/^1\.\d{4}(?:\.\d{1,2}(?:\.\d{1,2})?)?$/);
        }
      }
    }
    // Item 29 do Anexo III: a lei traz um dígito a menos.
    expect(codesOf("200029")).toContain("1.2301.99.0");
    expect(codesOf("200029")).toHaveLength(21);
    expect(codesOf("200041")).toEqual(["1.2205.12.00"]);
  });

  it.each([
    // Código completo, posição aberta (1.2302) e serviço funerário.
    ["200029", "123011100", true],
    ["200029", "123019900", true],
    ["200029", "123021100", true],
    ["200029", "126030000", true],
    ["200029", "123030000", false],
    ["200029", "122011100", false],
    ["200041", "122051200", true],
    ["200041", "122051300", false],
    ["200028", "122011100", true],
    ["200028", "122051200", false],
    ["200038", "114052100", true],
    ["200039", "111034100", true],
    // Item vetado do Anexo XI.
    ["200043", "118029000", false],
    ["200044", "115012000", true],
  ])("cClassTrib %s com NBS %s: %s", (classTrib, nbs, expected) => {
    expect(isNbsInList(listOf(classTrib), nbs)).toBe(expected);
  });

  it("vale desde 01/01/2026 e não existe para outros códigos", () => {
    expect(findNbsList("200029", "2025-12-31")).toBeUndefined();
    expect(findNbsList("200029", "2026-01-01")).toBeDefined();
    expect(findNbsList("000001", DATE)).toBeUndefined();
    expect(findNbsList("200052", DATE)).toBeUndefined();
  });
});
