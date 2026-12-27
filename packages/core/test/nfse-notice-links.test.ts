import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  auditNfseXml,
  buildCr101LegalBasis,
  buildCr102LegalBasis,
  buildCr103LegalBasis,
  buildCr104LegalBasis,
  buildCr105LegalBasis,
  buildCr106LegalBasis,
  buildCr107LegalBasis,
  buildCr108LegalBasis,
  buildCr109LegalBasis,
  formatLegalBasisSummary,
  splitLegalCitations,
} from "../src/index.js";
import { NFSE_CITATIONS } from "../src/rules/registry/nfse-citations.js";
import type { NfseNoticeName } from "../src/rules/registry/nfse-citations.js";
import { NFSE_NOTICES } from "../src/rules/registry/nfse-notices.js";
import { SCENARIO_ANSWERS, auditWithAnswers } from "./support/context.js";
import { NFSE_NOTICE_OPTIONS, buildNoticeXml } from "./support/nfse-notice-options.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const NAMES = Object.keys(NFSE_CITATIONS) as NfseNoticeName[];

/** O registro tem uma fonte, e não só uma lacuna? */
const hasSource = (name: NfseNoticeName): boolean =>
  NFSE_NOTICES[`NFSE.${name}`].sources.some((source) => "source" in source);

/** Nome de lei, ato ou documento técnico: tudo o que o leitor procuraria em um link. */
const SOURCE_NAME =
  /\b(?:LC|Lei|Decreto|Resolução|Ato Conjunto|NT|IT|Anexo|Comunicado|Cronograma)\s+\S+/g;

/** Fontes citadas em trecho sem link. */
const unlinkedSources = (text: string): readonly string[] =>
  splitLegalCitations(text).flatMap((part) =>
    part.link ? [] : (part.text.match(SOURCE_NAME) ?? []),
  );
const countLinks = (text: string): number =>
  splitLegalCitations(text).filter(({ link }) => link !== undefined).length;

describe("NFS-e: todo aviso decide se tem link", () => {
  it.each(NAMES)("%s", (name) => {
    const citation = NFSE_CITATIONS[name];
    const messages = NFSE_NOTICE_OPTIONS[name].map((options) => {
      // indZFMALC não está nos esquemas em produção e também gera o aviso de tag desconhecida.
      // O aviso de conflito com a resposta do usuário vem junto do que a nota já tinha.
      const isConflict = name === "regimeConflict" || name === "pisCofinsConflict";
      const notices = auditWithAnswers(
        buildNoticeXml(name, options),
        SCENARIO_ANSWERS[`NFSE.${name}`],
      ).notices.filter(
        ({ group, kind }) =>
          (name !== "freeTradeZone" || group !== "naoReconhecido") &&
          (!isConflict || kind === "warning"),
      );
      expect(notices).toHaveLength(1);
      return notices[0]?.message ?? "";
    });
    // Cada cenário exercita um texto diferente, salvo o MEI, reconhecido por dois campos.
    expect(new Set(messages).size).toBe(name === "mei" ? 1 : messages.length);
    for (const message of messages) {
      expect(unlinkedSources(message)).toEqual([]);
      expect(countLinks(message) > 0).toBe(hasSource(name));
      if (citation !== null) {
        expect(message).toContain(`(${citation}).`);
      }
    }
  });

  it("só o limite desta versão fica sem link", () => {
    expect(NAMES.filter((name) => !hasSource(name))).toEqual(["competenceAfter2026"]);
  });

  it("Simples Nacional: a lei e o cronograma dos campos que faltam", () => {
    const { notices } = auditNfseXml(buildNoticeXml("simples", { simplesOption: "3" }));
    const links = splitLegalCitations(notices[0]?.message ?? "").flatMap(({ link }) =>
      link ? [link.url] : [],
    );
    expect(links).toEqual([
      "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#art41",
      "https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009",
    ]);
  });
});

describe("NFS-e: toda citação dos achados tem link", () => {
  it("no catálogo de regras", () => {
    for (const basis of [
      buildCr101LegalBasis("1.01"),
      buildCr101LegalBasis("1.02"),
      buildCr101LegalBasis("1.02", { citesListedCases: true }),
      buildCr102LegalBasis(),
      buildCr103LegalBasis(),
      buildCr104LegalBasis(),
      buildCr105LegalBasis(),
      buildCr106LegalBasis(),
      buildCr107LegalBasis(),
      buildCr108LegalBasis(),
      buildCr109LegalBasis(),
    ]) {
      expect(unlinkedSources(formatLegalBasisSummary(basis))).toEqual([]);
    }
  });

  it("nos achados e avisos das fixtures", () => {
    const directory = path.join(ROOT, "fixtures");
    const files = fs.readdirSync(directory).filter((name) => /^nfse-.*\.xml$/.test(name));
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const { findings, notices } = auditNfseXml(
        fs.readFileSync(path.join(directory, name), "utf8"),
      );
      for (const { legalBasis } of findings) {
        expect(unlinkedSources(formatLegalBasisSummary(legalBasis)), name).toEqual([]);
      }
      for (const { message } of notices) {
        expect(unlinkedSources(message), name).toEqual([]);
      }
    }
  });
});
