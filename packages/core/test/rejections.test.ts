import { describe, expect, it } from "vitest";
import {
  auditNfeXml,
  auditNfseXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  describeRejection,
  formatReportAsJson,
} from "../src/index.js";
import type { AuditFinding, FindingRejection } from "../src/index.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";
import { REDUCED_60, buildNfse } from "./nfse-builder.js";
import { dif, loadFixture, red } from "./support/tax-adjustment-xml.js";

const TAXED = { cst: "000", cClassTrib: "000001" };
const REVERSED = { cst: "410", cClassTrib: "410026" };

const rejectionsOf = (findings: readonly AuditFinding[]) =>
  Object.fromEntries(
    findings.map(({ field, rejection }) => [
      field.replace(/^IBSCBS\.gIBSCBS\./, ""),
      rejection?.code ?? null,
    ]),
  );
const auditAt = (issuedAt: string | null, options: NfeOptions) =>
  auditNfeXml(buildNfe({ issuedAt, ...options })).findings;

describe("rejeição prevista: situação na data da nota", () => {
  const at = (date: string | null) =>
    auditAt(date && `${date}T12:00:00-03:00`, {
      ...TAXED,
      inner: buildGIbsCbs({ cbsValue: "5.00" }),
    }).find(({ field }) => field === "IBSCBS.gIBSCBS.gCBS.vCBS")?.rejection;

  it("muda no dia da entrada em produção", () => {
    const base = { code: "1069", rule: "UB67-10", source: "NT 2025.002 v1.62" };
    const productionSince = "2025-11-10";
    expect(at("2025-11-09")).toEqual({
      ...base,
      status: "inactive",
      productionSince,
    });
    expect(at("2025-11-10")).toEqual({
      ...base,
      status: "active",
      productionSince,
    });
    expect(at(null)).toEqual({ ...base, status: "undated", productionSince });
  });

  it("usa a data da própria regra", () => {
    const statusAt = (date: string) => auditAt(`${date}T12:00:00-03:00`, REVERSED)[0]?.rejection;
    expect(statusAt("2026-02-01")).toMatchObject({
      code: "1173",
      status: "inactive",
    });
    expect(statusAt("2026-02-02")).toMatchObject({
      status: "active",
      productionSince: "2026-02-02",
    });
  });

  it("cita a NT 2026.005 nas regras do Simples", () => {
    const [finding] = auditNfeXml(loadFixture("nfe-calendario-monofasica-marco-2027.xml")).findings;
    expect(finding?.rejection).toMatchObject({
      code: "1116",
      source: "NT 2025.002 v1.62",
      status: "inactive",
      productionSince: null,
    });
  });

  it("IBSCBS ausente: a 1115 ainda não está ativa", () => {
    const [finding] = auditNfeXml(loadFixture("nfe-cr001-sem-ibscbs.xml")).findings;
    expect(finding?.rejection).toEqual({
      code: "1115",
      rule: "UB12-10",
      source: "NT 2025.002 v1.62",
      status: "inactive",
      productionSince: null,
    });
  });

  it("nota de ajuste: a 1307 passa a contradição na data do cronograma", () => {
    const adjustmentAt = (date: string) =>
      auditAt(`${date}T12:00:00-03:00`, {
        ...TAXED,
        inner: buildGIbsCbs(),
        ide: "<finNFe>3</finNFe>",
      })[0]?.rejection;
    expect(adjustmentAt("2027-04-25")).toMatchObject({
      code: "1307",
      status: "inactive",
    });
    expect(adjustmentAt("2027-04-26")).toMatchObject({
      status: "conflicting",
      productionSince: null,
    });
  });
});

describe("rejeição prevista: valor do imposto", () => {
  it("não aparece quando só a redução está errada e a conta da nota fecha", () => {
    const { findings } = auditNfeXml(loadFixture("nfe-reducao-divergente.xml"));
    expect(rejectionsOf(findings)).toEqual({
      "gCBS.gRed.pRedAliq": "1063",
      "gCBS.vCBS": null,
      "gIBSUF.gRed.pRedAliq": "1034",
      "gIBSUF.vIBSUF": null,
      "gIBSMun.gRed.pRedAliq": "1046",
    });
  });

  it("não aparece quando falta a redução ou o diferimento é indevido, se a conta fecha", () => {
    const missing = auditNfeXml(loadFixture("nfe-reducao-ausente.xml")).findings;
    expect(rejectionsOf(missing)).toMatchObject({
      "gCBS.gRed": "1079",
      "gCBS.vCBS": null,
    });
    const undue = auditAt("2026-12-15T12:00:00-03:00", {
      ...TAXED,
      inner: buildGIbsCbs({ cbsValue: "4.50" }).replace(
        "</pCBS>",
        `</pCBS>${dif("50.0000", "4.50")}`,
      ),
    });
    expect(rejectionsOf(undue)).toMatchObject({
      "gCBS.gDif": "1090",
      "gCBS.vCBS": null,
    });
  });

  it("aparece quando o valor também falha na conta com a alíquota efetiva da nota", () => {
    const findings = auditAt("2026-12-15T12:00:00-03:00", {
      cst: "200",
      cClassTrib: "200028",
      inner: buildGIbsCbs({ cbsValue: "7.00" }).replace(
        "</pCBS>",
        `</pCBS>${red("50.0000", "0.4500")}`,
      ),
    });
    expect(rejectionsOf(findings)).toMatchObject({
      "gCBS.gRed.pRedAliq": "1063",
      "gCBS.vCBS": "1069",
    });
  });

  it("segue a tolerância de R$ 0,01 da NT", () => {
    const codeOf = (cbsValue: string) =>
      rejectionsOf(
        auditAt("2026-12-15T12:00:00-03:00", {
          ...TAXED,
          inner: buildGIbsCbs({ cbsValue }),
        }),
      );
    expect(codeOf("9.01")).not.toHaveProperty("gCBS.vCBS");
    expect(codeOf("9.02")["gCBS.vCBS"]).toBe("1069");
    expect(codeOf("8.98")["gCBS.vCBS"]).toBe("1069");
  });

  it("cada tributo e cada total têm a própria rejeição", () => {
    const findings = auditAt("2026-12-15T12:00:00-03:00", {
      ...TAXED,
      inner: buildGIbsCbs({
        ibsUfValue: "2.00",
        ibsMunValue: "3.00",
        ibsValue: "5.00",
        cbsValue: "8.00",
      }),
    });
    expect(rejectionsOf(findings)).toMatchObject({
      "gIBSUF.vIBSUF": "1041",
      "gIBSMun.vIBSMun": "1052",
      "gCBS.vCBS": "1069",
      "IBSCBSTot.gIBS.gIBSUF.vIBSUF": "1080",
      "IBSCBSTot.gIBS.gIBSMun.vIBSMun": "1084",
      "IBSCBSTot.gIBS.vIBS": "1085",
      "IBSCBSTot.gCBS.vCBS": "1091",
    });
  });
});

describe("rejeição prevista: sem inventar", () => {
  it("total que a NT só descreve no leiaute não cita rejeição", () => {
    const { findings } = auditNfeXml(loadFixture("nfe-cr006-total-divergente.xml"));
    const base = findings.find(({ field }) => field === "IBSCBSTot.vBCIBSCBS");
    expect(base).toBeDefined();
    expect(base).not.toHaveProperty("rejection");
  });

  it("código ausente não cita rejeição", () => {
    const findings = auditAt("2026-12-15T12:00:00-03:00", {
      cst: "",
      cClassTrib: "",
    });
    expect(findings.map(({ ruleCode }) => ruleCode)).toEqual(["CR002", "CR003"]);
    expect(findings.filter(({ rejection }) => rejection !== undefined)).toEqual([]);
  });
});

describe("rejeição prevista: NFS-e", () => {
  it("cita a regra do Anexo I, sem data de produção", () => {
    const { findings } = auditNfseXml(buildNfse({ ...REDUCED_60, uf: {}, mun: {}, cbs: {} }));
    const reduction = findings.find(({ field }) => field === "IBSCBS.valores.fed.pRedAliqCBS");
    expect(reduction?.rejection).toEqual({
      code: "E1551",
      rule: null,
      source: "Anexo I da NFS-e",
      status: "undated",
      productionSince: null,
    });
  });

  it("falta do grupo: fontes em contradição, só no leiaute que tem a E0855", () => {
    const rejectionAt = (layout: "1.01" | "1.02") =>
      auditNfseXml(buildNfse({ layout, declared: false, calculated: false })).findings[0]
        ?.rejection;
    expect(rejectionAt("1.02")).toMatchObject({
      code: "E0855",
      status: "conflicting",
    });
    expect(rejectionAt("1.01")).toBeUndefined();
  });

  it("grupo sem os valores: a E0855, que trata da falta do grupo, não é citada", () => {
    const [finding] = auditNfseXml(buildNfse({ withTaxes: false })).findings;
    expect(finding?.ruleCode).toBe("CR101");
    expect(finding?.rejection).toBeUndefined();
  });
});

describe("rejeição prevista: texto e JSON", () => {
  const SEFAZ = { code: "1041", rule: "UB35-10", source: "NT 2025.002 v1.62" } as const;
  const ANNEX = { code: "E0855", rule: null, source: "Anexo I da NFS-e" } as const;
  const SINCE = { productionSince: "2025-11-10" } as const;
  const NO_DATE = { productionSince: null } as const;

  it.each<[FindingRejection, string]>([
    [
      { ...SEFAZ, status: "active", ...SINCE },
      "1041 (NT 2025.002 v1.62, regra UB35-10), em produção desde 10/11/2025",
    ],
    [
      { ...SEFAZ, status: "inactive", ...SINCE },
      "1041 (NT 2025.002 v1.62, regra UB35-10), em produção só a partir de 10/11/2025, depois da emissão da nota",
    ],
    [
      { ...SEFAZ, status: "inactive", ...NO_DATE },
      "1041 (NT 2025.002 v1.62, regra UB35-10), ainda não ativa em produção",
    ],
    [
      { ...SEFAZ, status: "undated", ...SINCE },
      "1041 (NT 2025.002 v1.62, regra UB35-10), em produção desde 10/11/2025 (a nota não tem data de emissão válida para comparar)",
    ],
    [
      { ...ANNEX, status: "undated", ...NO_DATE },
      "E0855 (Anexo I da NFS-e), sem data de produção localizada",
    ],
    [
      { ...ANNEX, status: "conflicting", ...NO_DATE },
      "E0855 (Anexo I da NFS-e), mas as fontes oficiais se contradizem sobre ela",
    ],
  ])("%o", (rejection, text) => {
    expect(describeRejection(rejection)).toBe(text);
  });

  it("o JSON traz a rejeição em todo achado, null quando não há", () => {
    const audit = auditNfeXml(loadFixture("nfe-reducao-divergente.xml"));
    const invoice = createInvoiceReportFromAudit("a.xml", "a.xml", audit);
    const json = JSON.parse(formatReportAsJson(buildBatchReport([invoice]))) as {
      schemaVersion: number;
      invoices: { findings: { rejection: FindingRejection | null }[] }[];
    };
    expect(json.schemaVersion).toBe(2);
    expect(json.invoices[0]?.findings.map(({ rejection }) => rejection)).toEqual(
      audit.findings.map(({ rejection }) => rejection ?? null),
    );
    expect(json.invoices[0]?.findings[1]).toHaveProperty("rejection", null);
  });
});
