import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CBS_RATE_ENTRIES,
  CBS_REFERENCE_ENTRIES,
  GOV_PURCHASE_REDUCTION_ENTRIES,
  canonicalStringify,
  findCbsRate,
  findCbsReference,
  findClassTrib,
  findClassTribsByCst,
  findCredPres,
  findCst,
  findGovPurchaseReduction,
  getAllClassTribs,
  getAllCredPres,
  getAllCsts,
  getManifest,
  getRecordProvenance,
  getSourceById,
  isValidAtDate,
} from "../src/index.js";

const SHA256_HEX = /^[a-f0-9]{64}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CST_CODES = [
  "000", "010", "011", "200", "220", "221", "222", "400", "410",
  "510", "515", "550", "620", "800", "810", "811", "820", "830",
];

function sha256OfCanonical(value: unknown): string {
  return createHash("sha256").update(canonicalStringify(value), "utf8").digest("hex");
}

describe("@audita-reforma/dados — integridade estrutural e proveniência", () => {
  const manifest = getManifest();
  const csts = getAllCsts();
  const classTribs = getAllClassTribs();
  const credPres = getAllCredPres();

  it("expõe manifesto versionado com fontes oficiais do Portal Nacional da NF-e", () => {
    expect(manifest.schemaVersion).toBe(2);
    expect(manifest.entries).toHaveLength(5);

    const ids = new Set(manifest.entries.map((entry) => entry.id));
    expect(ids.size).toBe(manifest.entries.length);

    for (const entry of manifest.entries) {
      expect(entry.sourceUrl.startsWith("https://www.nfe.fazenda.gov.br/")).toBe(true);
      expect(entry.publishedAt).toMatch(ISO_DATE);
      expect(entry.collectedAt).toMatch(ISO_DATE);
      expect(entry.sourceSha256).toMatch(SHA256_HEX);
      expect(entry.datasetSha256).toMatch(SHA256_HEX);
      expect(entry.sizeBytes).toBeGreaterThan(0);
      expect(entry.recordCount).toBeGreaterThan(0);
    }
  });

  it("traz as mudanças da v1.80 do IT 2025.002", () => {
    const added = [
      "200057", "200058", "200059", "410038", "410039", "510002", "550030", "550031", "820010",
    ];
    for (const code of added) {
      expect(findClassTrib(code)?.validity, code).toEqual({ start: "2026-01-01", end: null });
    }
    expect(findClassTrib("510002")?.documents).toMatchObject({ nfe: false, duimp: true });
    expect(findClassTrib("550024")?.documents.nfe).toBe(true);
    expect(findClassTrib("550025")?.documents.nfe).toBe(true);
    // A NFC-e deixou de aceitar o código; a NF-e continua aceitando.
    expect(findClassTrib("200015")?.documents).toMatchObject({ nfe: true, nfce: false });
  });

  it("mantém todos os CSTs, com ao menos um cClassTrib em cada", () => {
    expect(csts.map(({ code }) => code)).toEqual(CST_CODES);
    for (const code of CST_CODES) {
      expect(findClassTribsByCst(code).length, code).toBeGreaterThan(0);
    }
  });

  it("registra os atos do Diário Oficial com publicação, endereço e SHA-256", () => {
    expect(manifest.legalActs.length).toBeGreaterThan(0);
    for (const act of manifest.legalActs) {
      expect(act.sourceUrl.startsWith("https://pesquisa.in.gov.br/")).toBe(true);
      expect(act.publication).toMatch(/^DOU nº \d+, de \d{2}\/\d{2}\/\d{4}, Seção \d, p\. \d+$/);
      expect(act.publishedAt).toMatch(ISO_DATE);
      expect(act.collectedAt).toMatch(ISO_DATE);
      expect(act.sourceSha256).toMatch(SHA256_HEX);
      expect(act.sizeBytes).toBeGreaterThan(0);
    }
    const actIds = manifest.legalActs.map((act) => act.id);
    for (const entry of CBS_REFERENCE_ENTRIES) {
      expect(actIds).toContain(entry.sourceId);
    }
  });

  it("traz a alíquota de referência e o redutor da CBS só para 2027 (Resolução nº 61/2026)", () => {
    for (const date of ["2027-01-01", "2027-12-31"]) {
      expect(findCbsReference(date)).toMatchObject({
        referenceRateBps: 1_050,
        govPurchaseReductionBps: 3_970,
      });
    }
    expect(findCbsReference("2026-12-31")).toBeUndefined();
    expect(findCbsReference("2028-01-01")).toBeUndefined();
  });

  it("traz a alíquota da CBS de 2026 e de 2027 (IT 2026.002 v2.00)", () => {
    const [rate2026, rate2027, ...others] = CBS_RATE_ENTRIES;
    expect(others).toEqual([]);
    expect(rate2026).toMatchObject({ year: 2026, rateBps: 90, rateText: "8.9999999999999993E-3" });
    expect(rate2027).toMatchObject({ year: 2027, rateBps: 1_040, rateText: "0.104" });
    expect(getRecordProvenance(rate2026!)).toMatchObject({
      table: "pCBS",
      documentVersion: "IT 2026.002 v2.00",
      publishedAt: "2026-12-24",
      sourceSha256: "f27db0f330cb1aff747b52e49a434a7429dc18b3f650b4c1c401b02b4bbc1765",
    });
    for (const [date, rate] of [
      ["2025-12-31", undefined],
      ["2026-01-01", rate2026],
      ["2026-12-31", rate2026],
      ["2027-01-01", rate2027],
      ["2028-01-01", undefined],
    ] as const) {
      expect(findCbsRate(date)).toBe(rate);
    }
  });

  it("traz o redutor de compra governamental só para 2027 (IT 2026.005 v1.00)", () => {
    const [entry, ...others] = GOV_PURCHASE_REDUCTION_ENTRIES;
    expect(others).toEqual([]);
    expect(entry).toMatchObject({ year: 2027, reductionBps: 3_970 });
    expect(getRecordProvenance(entry!)).toMatchObject({
      table: "pRedutor",
      documentVersion: "IT 2026.005 v1.00",
      publishedAt: "2026-12-24",
      sourceSha256: "fa085c32eead3827c1b46fb0676a954bffa5d3c43ad393ae2f1fc8007d7bde1e",
    });
    for (const [date, expected] of [
      ["2026-12-31", undefined],
      ["2027-01-01", entry],
      ["2027-12-31", entry],
      ["2028-01-01", undefined],
    ] as const) {
      expect(findGovPurchaseReduction(date)).toBe(expected);
    }
  });

  it("o redutor da tabela confere com o do Senado Federal, usado pela regra", () => {
    // Se este teste falhar após uma atualização, as fontes divergem: decidir antes de publicar.
    for (const { reductionBps, validity } of GOV_PURCHASE_REDUCTION_ENTRIES) {
      const reference = findCbsReference(validity.start!);
      expect(reference).toBeDefined();
      expect(reductionBps).toBe(reference!.govPurchaseReductionBps);
    }
  });

  it("quando a tabela trouxer a alíquota de um ano, ela confere com a da lei (art. 347)", () => {
    // Se este teste falhar após uma atualização, a tabela e a lei divergem: decidir antes de publicar.
    for (const { rateBps, validity } of CBS_RATE_ENTRIES) {
      const reference = findCbsReference(validity.start!);
      if (rateBps !== null && reference !== undefined) {
        expect(rateBps).toBe(reference.referenceRateBps - 10);
      }
    }
  });

  it("valida formato de 3 dígitos, unicidade e proveniência de todos os CSTs", () => {
    expect(csts.length).toBeGreaterThan(0);
    const seen = new Set<string>();

    for (const cst of csts) {
      expect(cst.code).toMatch(/^\d{3}$/);
      expect(seen.has(cst.code)).toBe(false);
      seen.add(cst.code);

      expect(cst.description.trim().length).toBeGreaterThan(0);
      const provenance = getRecordProvenance(cst);
      expect(provenance.table).toBe("cst");
      expect(getSourceById(cst.sourceId)).toBe(provenance);
    }
  });

  it("valida formato de 6 dígitos, unicidade, CST existente, bps exatos e proveniência de todos os cClassTribs", () => {
    expect(classTribs.length).toBeGreaterThan(0);
    const seen = new Set<string>();

    for (const entry of classTribs) {
      expect(entry.code).toMatch(/^\d{6}$/);
      expect(seen.has(entry.code)).toBe(false);
      seen.add(entry.code);

      const parentCst = findCst(entry.cst);
      expect(parentCst, `cClassTrib ${entry.code} aponta para CST inexistente ${entry.cst}`).toBeDefined();
      expect(entry.flags.baseReduction).toBe(parentCst?.flags.baseReduction);

      expect(Number.isInteger(entry.reductionIbsBps)).toBe(true);
      expect(Number.isInteger(entry.reductionCbsBps)).toBe(true);
      expect(entry.reductionIbsBps).toBeGreaterThanOrEqual(0);
      expect(entry.reductionIbsBps).toBeLessThanOrEqual(10_000);
      expect(entry.reductionCbsBps).toBeGreaterThanOrEqual(0);
      expect(entry.reductionCbsBps).toBeLessThanOrEqual(10_000);

      expect(entry.rateType.trim().length).toBeGreaterThan(0);

      if (entry.validity.start !== null) {
        expect(entry.validity.start).toMatch(ISO_DATE);
      }
      if (entry.validity.end !== null) {
        expect(entry.validity.end).toMatch(ISO_DATE);
      }
      if (entry.validity.start !== null && entry.validity.end !== null) {
        expect(entry.validity.start <= entry.validity.end).toBe(true);
      }

      const provenance = getRecordProvenance(entry);
      expect(provenance.table).toBe("cClassTrib");
    }

    expect(findClassTribsByCst("000").length).toBeGreaterThan(0);
  });

  it("valida formato, unicidade, referência cClassTrib e alíquotas fixas normalizadas em cCredPres", () => {
    expect(credPres.length).toBeGreaterThan(0);
    const seen = new Set<string>();

    for (const entry of credPres) {
      expect(entry.code).toMatch(/^\d{2}$/);
      expect(seen.has(entry.code)).toBe(false);
      seen.add(entry.code);

      if (entry.referencedClassTrib !== null && /^\d{6}$/.test(entry.referencedClassTrib)) {
        expect(findClassTrib(entry.referencedClassTrib)).toBeDefined();
      }

      if (entry.cbsFixedRateBps !== null) {
        expect(Number.isInteger(entry.cbsFixedRateBps)).toBe(true);
        expect(entry.cbsFixedRateBps).toBeGreaterThanOrEqual(0);
        expect(entry.cbsFixedRateBps).toBeLessThanOrEqual(10_000);
      }
      if (entry.ibsFixedRateBps !== null) {
        expect(Number.isInteger(entry.ibsFixedRateBps)).toBe(true);
        expect(entry.ibsFixedRateBps).toBeGreaterThanOrEqual(0);
        expect(entry.ibsFixedRateBps).toBeLessThanOrEqual(10_000);
      }

      const provenance = getRecordProvenance(entry);
      expect(provenance.table).toBe("cCredPres");
    }

    // Confirma preservação do texto bruto oficial + normalização exata de 7% (700 bps) e 7,5% (750 bps)
    const cred03 = findCredPres("03");
    expect(cred03?.cbsRateRule).toBe("7.0000000000000007E-2");
    expect(cred03?.cbsFixedRateBps).toBe(700);
    expect(cred03?.ibsFixedRateBps).toBeNull();
    expect(cred03?.ibsRateRule).toContain("1,3%");

    const cred09 = findCredPres("09");
    expect(cred09?.ibsRateRule).toBe("7.4999999999999997E-2");
    expect(cred09?.ibsFixedRateBps).toBe(750);

    const cred13 = findCredPres("13");
    expect(cred13?.cbsRateRule).toBe("7.0000000000000007E-2");
    expect(cred13?.cbsFixedRateBps).toBe(700);
  });

  it("confere contagem de registros e hash SHA-256 canônico (datasetSha256) de todas as tabelas do manifesto", () => {
    const datasets = {
      cst: csts,
      cClassTrib: classTribs,
      cCredPres: credPres,
      pCBS: CBS_RATE_ENTRIES,
      pRedutor: GOV_PURCHASE_REDUCTION_ENTRIES,
    };

    for (const entry of manifest.entries) {
      const data = datasets[entry.table];
      expect(data.length).toBe(entry.recordCount);
      expect(sha256OfCanonical(data)).toBe(entry.datasetSha256);
    }
  });

  it("aplica semântica de intervalo fechado [start, end] na vigência, incluindo 220001-220003", () => {
    for (const code of ["220001", "220002", "220003"]) {
      const entry = findClassTrib(code);
      expect(entry).toBeDefined();
      expect(entry?.validity).toEqual({ start: "2026-01-01", end: "2026-01-01" });

      expect(isValidAtDate(entry!.validity, "2025-12-31")).toBe(false);
      expect(isValidAtDate(entry!.validity, "2026-01-01")).toBe(true);
      expect(isValidAtDate(entry!.validity, "2026-01-02")).toBe(false);
    }

    const active = findClassTrib("000001");
    expect(active?.validity).toEqual({ start: "2026-01-01", end: null });
    expect(isValidAtDate(active!.validity, "2025-12-31")).toBe(false);
    expect(isValidAtDate(active!.validity, "2026-01-01")).toBe(true);
    expect(isValidAtDate(active!.validity, "2027-06-15")).toBe(true);

    expect(isValidAtDate({ start: null, end: null }, "2027-01-01")).toBe(true);
    expect(() => isValidAtDate({ start: null, end: null }, "01/01/2027")).toThrow(RangeError);
  });
});
