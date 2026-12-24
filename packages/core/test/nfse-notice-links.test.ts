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
  formatLegalBasisSummary,
  splitLegalCitations,
} from "../src/index.js";
import { NFSE_NOTICE_SOURCES } from "../src/rules/nfse/notices.js";
import type { NfseNoticeId, NfseNoticeSource } from "../src/rules/nfse/notices.js";
import { buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const NFSE_RULES = path.join(ROOT, "packages/core/src/rules/nfse");

const MISSING: NfseOptions = { declared: false, calculated: false };
const pisCofins = (cst: string, retention = "0") =>
  `<CST>${cst}</CST><vPis>16.50</vPis><vCofins>76.00</vCofins><tpRetPisCofins>${retention}</tpRetPisCofins>`;

/** Uma nota para cada texto de cada aviso. Aviso novo sem cenário não passa no typecheck. */
const SCENARIOS: Record<NfseNoticeId, readonly NfseOptions[]> = {
  layout: [{ version: "1.00" }],
  mei: [{ simplesOption: "2" }, { statusCode: "107" }],
  simples: [{ simplesOption: "3" }],
  invalidRegime: [{ simplesOption: null }],
  invalidCompetence: [{ competence: null }],
  competenceBefore2026: [{ competence: "2025-12-31" }],
  competenceAfter2026: [{ competence: "2027-01-01" }],
  emissionType: [{ emissionType: "2" }, { emissionType: "9" }],
  status: [{ statusCode: "102" }, { statusCode: "103" }, { statusCode: "999" }],
  issuerRole: [{ issuerRole: "2" }, { issuerRole: "3" }, { issuerRole: "9" }],
  adjustmentNote: [{ purpose: "1" }, { purpose: "2" }],
  invalidPurpose: [{ purpose: null }],
  govPurchase: [{ extra: { calculated: "<pRedutor>10.00</pRedutor>" } }],
  realEstate: [{ serviceCode: "990301" }],
  condominium: [{ serviceCode: "990501" }],
  divergentTables: [{ cst: "011", cClassTrib: "011001" }],
  realEstateLease: [{ cst: "221", cClassTrib: "221001" }],
  beforeMandatoryDate: [{ ...MISSING, competence: "2026-09-30" }],
  testEnvironment: [{ ...MISSING, environment: "2" }],
  invalidServiceCode: [{ ...MISSING, serviceCode: "1701" }],
  laterService: [
    { ...MISSING, serviceCode: "010301" },
    { ...MISSING, serviceCode: "990101" },
  ],
  specificRegime: [
    { ...MISSING, serviceCode: "150101" },
    { ...MISSING, serviceCode: "042201" },
  ],
  digitalPlatform: [
    { ...MISSING, serviceCode: "100501" },
    { ...MISSING, intermediary: true },
  ],
  individualIssuer: [MISSING],
  nominalRate: [{ environment: "2", cbs: { rate: "5.00", value: "42.88" } }],
  untaxedValue: [{ cst: "410", cClassTrib: "410001" }],
  presumedCredit: [{ extra: { declaredGroup: "<cCredPres>01</cCredPres>" } }],
  creditOperation: [{ cst: "800", cClassTrib: "800001", calculated: false }],
  regularTaxation: [{ extra: { declaredGroup: "<gTribRegular/>" } }],
  deferral: [{ cbs: { deferral: "1.00" } }],
  freeTradeZone: [{ extra: { declared: "<indZFMALC>1</indZFMALC>" } }],
  baseAdjustment: [{ extra: { adjustment: "<vDedRed><vDR>10.00</vDR></vDedRed>" } }],
  missingIss: [{ iss: null }],
  pisCofins: [
    { pisCofins: null },
    { pisCofins: pisCofins("06") },
    { pisCofins: pisCofins("99") },
    { pisCofins: pisCofins("01", "1") },
    { pisCofins: pisCofins("01", "") },
  ],
  negativeBase: [{ unconditionalDiscount: "990.00" }],
  unrecognizedTags: [{ extra: { calculated: "<xNovo>1</xNovo>" } }],
};

const IDS = Object.keys(NFSE_NOTICE_SOURCES) as NfseNoticeId[];

/** Nome de lei, ato ou documento técnico: tudo o que o leitor procuraria em um link. */
const SOURCE_NAME =
  /\b(?:LC|Lei|Decreto|Resolução|Ato Conjunto|NT|IT|Anexo|Comunicado|Cronograma)\s+\S+/g;

/** Fontes citadas em trecho sem link. */
const unlinkedSources = (text: string): readonly string[] =>
  splitLegalCitations(text).flatMap((part) => (part.link ? [] : (part.text.match(SOURCE_NAME) ?? [])));
const countLinks = (text: string): number =>
  splitLegalCitations(text).filter(({ link }) => link !== undefined).length;

function auditScenario(id: NfseNoticeId, options: NfseOptions) {
  const xml = buildNfse(options);
  // O emitente pessoa física não tem opção no gerador.
  return auditNfseXml(
    id === "individualIssuer"
      ? xml.replace("<emit><CNPJ>00000000000191</CNPJ>", "<emit><CPF>00000000191</CPF>")
      : xml,
  );
}

describe("NFS-e: todo aviso decide se tem link", () => {
  it.each(IDS)("%s", (id) => {
    const source: NfseNoticeSource = NFSE_NOTICE_SOURCES[id];
    const messages = SCENARIOS[id].map((options) => {
      // indZFMALC não está nos esquemas em produção e também gera o aviso de tag desconhecida.
      const notices = auditScenario(id, options).notices.filter(
        ({ group }) => id !== "freeTradeZone" || group !== "naoReconhecido",
      );
      expect(notices).toHaveLength(1);
      return notices[0]?.message ?? "";
    });
    // Cada cenário exercita um texto diferente, salvo o MEI, reconhecido por dois campos.
    expect(new Set(messages).size).toBe(id === "mei" ? 1 : messages.length);
    for (const message of messages) {
      expect(unlinkedSources(message)).toEqual([]);
      if (source.kind === "none") {
        expect(countLinks(message)).toBe(0);
        expect(source.why).toMatch(/\S/);
      } else {
        expect(countLinks(message)).toBeGreaterThan(0);
      }
      if (source.kind === "cited") {
        expect(message).toContain(`(${source.citation}).`);
      }
    }
  });

  it("só o limite desta versão fica sem link", () => {
    const withoutLink = IDS.filter((id) => NFSE_NOTICE_SOURCES[id].kind === "none");
    expect(withoutLink).toEqual(["competenceAfter2026"]);
  });

  it("nenhum aviso é criado fora do construtor que exige a decisão", () => {
    const files = fs
      .readdirSync(NFSE_RULES)
      .filter((name) => fs.readFileSync(path.join(NFSE_RULES, name), "utf8").includes("NOT_CHECKED\""));
    expect(files).toEqual(["notices.ts"]);
  });

  it("Simples Nacional: a lei e o cronograma dos campos que faltam", () => {
    const { notices } = auditScenario("simples", { simplesOption: "3" });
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
      buildCr102LegalBasis(),
      buildCr103LegalBasis(),
      buildCr104LegalBasis(),
      buildCr105LegalBasis(),
      buildCr106LegalBasis(),
      buildCr107LegalBasis(),
      buildCr108LegalBasis(),
    ]) {
      expect(unlinkedSources(formatLegalBasisSummary(basis))).toEqual([]);
    }
  });

  it("nos achados e avisos das fixtures", () => {
    const directory = path.join(ROOT, "fixtures");
    const files = fs.readdirSync(directory).filter((name) => /^nfse-.*\.xml$/.test(name));
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const { findings, notices } = auditNfseXml(fs.readFileSync(path.join(directory, name), "utf8"));
      for (const { legalBasis } of findings) {
        expect(unlinkedSources(formatLegalBasisSummary(legalBasis)), name).toEqual([]);
      }
      for (const { message } of notices) {
        expect(unlinkedSources(message), name).toEqual([]);
      }
    }
  });
});
