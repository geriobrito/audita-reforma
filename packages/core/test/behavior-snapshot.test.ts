import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  auditXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  formatReportAsCsv,
  formatReportAsJson,
} from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import {
  DEFAULT_TOTAL,
  EMPTY_TOTAL,
  buildGIbsCbs,
  buildGTribSn,
  buildNfe,
  buildSimplesTotal,
} from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";
import { REDUCED_60, buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";
import { dev, dif, red } from "./support/tax-adjustment-xml.js";

/**
 * Retrato do relatório inteiro: fixtures e cenários sintéticos nas datas em que alguma regra muda.
 * Qualquer mudança de texto, ordem, gravidade, valor ou data aparece como diferença no arquivo.
 * Mudança proposital: rode `npx vitest run packages/core/test/behavior-snapshot.test.ts -u`, confira
 * a diferença linha a linha e explique o motivo no commit.
 */

const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");

/** Véspera e dia de cada mudança de regra. */
const DATES = [
  "2024-12-31", "2025-01-01", "2025-12-31", "2026-01-01", "2026-02-01", "2026-02-02",
  "2026-08-02", "2026-08-03", "2026-09-30", "2026-10-01", "2026-10-29", "2026-10-30", "2026-11-30", "2026-12-01",
  "2026-12-03", "2026-12-04", "2026-12-08", "2026-12-09", "2026-12-13", "2026-12-14",
  "2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01", "2027-03-21", "2027-03-22",
  "2027-04-25", "2027-04-26", "2027-12-31", "2028-01-01", "2028-12-31", "2029-01-01",
] as const;

/** Resultado inteiro, com a ordem das chaves. A versão do núcleo muda a cada release e fica de fora. */
function serialize(result: AuditResult): string {
  return JSON.stringify({ ...result, coreVersion: "" }, (_key, value: unknown) =>
    typeof value === "bigint" ? `${value}n` : value,
  );
}

const hash = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 12);

function summarize({ findings, notices }: AuditResult): string {
  return (
    [
      ...findings.map(({ ruleCode, field }) => `${ruleCode} ${field}`),
      ...notices.map(({ group }) => `~${group}`),
    ].join(", ") || "ok"
  );
}

/** Uma linha por faixa de datas com o mesmo resumo; o hash cobre o relatório de todas elas. */
function describeByDate(build: (date: string | null) => string): readonly string[] {
  const ranges: { from: string; to: string; summary: string; reports: string[] }[] = [];
  for (const date of [...DATES, null]) {
    const result = auditXml(build(date));
    const summary = summarize(result);
    const label = date ?? "sem data";
    const last = ranges.at(-1);
    if (last?.summary === summary && date !== null) {
      last.to = label;
      last.reports.push(serialize(result));
    } else {
      ranges.push({ from: label, to: label, summary, reports: [serialize(result)] });
    }
  }
  return ranges.map(
    ({ from, to, summary, reports }) =>
      `  ${from === to ? from : `${from} a ${to}`} | ${hash(reports.join("\n"))} | ${summary}`,
  );
}

const TAXED = { cst: "000", cClassTrib: "000001" };
const TAXED_FULL = { ...TAXED, inner: buildGIbsCbs(), total: DEFAULT_TOTAL };
const RATES_2027 = buildGIbsCbs({
  ibsUfRate: "0.0500",
  ibsUfValue: "0.50",
  ibsMunRate: "0.0500",
  ibsMunValue: "0.50",
  ibsValue: "1.00",
  cbsRate: "10.4000",
  cbsValue: "104.00",
});
const purpose = (code: string, extra = "") => `<finNFe>${code}</finNFe>${extra}`;
const gov = (entity: string, reduction: string) =>
  `<finNFe>1</finNFe><gCompraGov><tpEnteGov>${entity}</tpEnteGov><pRedutor>${reduction}</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>`;
const PURE = "<CRT>1</CRT>";
const EXCESS = "<CRT>2</CRT>";
const HYBRID = "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>";
const pending = (type: string) => `<CRT>3</CRT><tpRegimeIBSCBS>${type}</tpRegimeIBSCBS>`;
const MEI = "<CRT>4</CRT>";
const ACTIVITY = "<cAtivSN>01</cAtivSN>";
/** Um subgrupo em cada tributo do item. */
const withSlices = (groups: (rate: string) => string) =>
  buildGIbsCbs()
    .replace("</pIBSUF>", `</pIBSUF>${groups("0.1000")}`)
    .replace("</pIBSMun>", `</pIBSMun>${groups("0.0000")}`)
    .replace("</pCBS>", `</pCBS>${groups("0.9000")}`);
const withGroup = (cst: string, cClassTrib: string, inner: string) => ({
  cst,
  cClassTrib,
  inner,
  total: DEFAULT_TOTAL,
});

interface NfeScenario extends NfeOptions {
  /** Remove o grupo IBSCBS do item e o total. */
  readonly isGroupMissing?: boolean;
  readonly cfop?: string;
}

const missing = (options: Partial<NfeScenario> = {}): NfeScenario => ({
  ...TAXED,
  ...options,
  isGroupMissing: true,
});

const NFE_SCENARIOS: Readonly<Record<string, NfeScenario>> = {
  "sem IBSCBS, regime normal": missing(),
  "sem IBSCBS, Simples": missing({ emit: PURE }),
  "sem IBSCBS, excesso de sublimite": missing({ emit: EXCESS }),
  "sem IBSCBS, MEI": missing({ emit: MEI }),
  "sem IBSCBS, ajuste": missing({ ide: purpose("3") }),
  "sem IBSCBS, devolução": missing({ ide: purpose("4") }),
  "sem IBSCBS, complementar": missing({ ide: purpose("2") }),
  "sem IBSCBS, retorno por recusa": missing({
    ide: purpose("5", "<tpNFCredito>03</tpNFCredito>"),
  }),
  "sem IBSCBS, combustível": missing({
    prod: "<comb><cProdANP>210203001</cProdANP></comb>",
  }),
  "sem IBSCBS, importação": missing({ cfop: "3102" }),
  "sem IBSCBS, CFOP inválido": missing({ cfop: "9999" }),
  "sem IBSCBS, tags inválidas": missing({ ide: "", emit: "<CRT>9</CRT>" }),
  "sem IBSCBS, emitente com CPF": missing({ emit: "<CPF>00000000191</CPF><CRT>3</CRT>" }),
  "sem IBSCBS, emitente com CNPJ": missing({ emit: "<CNPJ>00000000000191</CNPJ><CRT>3</CRT>" }),
  "sem gIBSCBS": { ...TAXED },
  "sem gIBSCBS, Simples": { ...TAXED, emit: PURE, prod: ACTIVITY },
  "sem gIBSCBS, devolução": { ...TAXED, ide: purpose("4") },
  "sem gIBSCBS, tags inválidas": { ...TAXED, ide: "" },
  "gIBSCBS indevido": withGroup("410", "410001", buildGIbsCbs()),
  "sem gIBSCBSMono": { cst: "620", cClassTrib: "620001" },
  "sem gIBSCBSMono, Simples": { cst: "620", cClassTrib: "620001", emit: PURE, prod: ACTIVITY },
  "sem gIBSCBSMono, devolução": { cst: "620", cClassTrib: "620001", ide: purpose("4") },
  "gIBSCBSMono indevido": withGroup("410", "410001", "<gIBSCBSMono/>"),
  "sem gTransfCred": { cst: "800", cClassTrib: "800001" },
  "gTransfCred indevido": withGroup("410", "410001", "<gTransfCred/>"),
  "sem gAjusteCompet": { cst: "811", cClassTrib: "811001" },
  "gAjusteCompet indevido": withGroup("410", "410001", "<gAjusteCompet/>"),
  "sem gCredPresIBSZFM": { cst: "810", cClassTrib: "810001" },
  "gCredPresIBSZFM indevido": withGroup("410", "410001", "<gCredPresIBSZFM/>"),
  "sem gTribRegular": withGroup("550", "550001", buildGIbsCbs()),
  "gTribRegular indevido": withGroup("000", "000001", buildGIbsCbs({ extra: "<gTribRegular/>" })),
  "sem gEstornoCred": { cst: "410", cClassTrib: "410026" },
  "gEstornoCred indevido": withGroup(
    "410",
    "410001",
    "<gEstornoCred><vIBSEstCred>1.00</vIBSEstCred><vCBSEstCred>9.00</vCBSEstCred></gEstornoCred>",
  ),
  "gEstornoCred indevido, perda em estoque": {
    ...withGroup(
      "410",
      "410001",
      "<gEstornoCred><vIBSEstCred>1.00</vIBSEstCred><vCBSEstCred>9.00</vCBSEstCred></gEstornoCred>",
    ),
    ide: purpose("6", "<tpNFDebito>07</tpNFDebito>"),
  },
  "gTribCompraGov indevido": withGroup(
    "000",
    "000001",
    buildGIbsCbs({ extra: "<gTribCompraGov/>" }),
  ),
  "ajuste com IBSCBS": { ...TAXED_FULL, ide: purpose("3") },
  "MEI com IBSCBS": { ...TAXED_FULL, emit: MEI },
  "MEI com IBSCBS, devolução": { ...TAXED_FULL, emit: MEI, ide: purpose("4") },
  "MEI com IBSCBS, sem finalidade": { ...TAXED_FULL, emit: MEI, ide: "" },
  "sem CST e sem cClassTrib": { cst: "", cClassTrib: "" },
  "CST e cClassTrib inexistentes": { cst: "999", cClassTrib: "999999" },
  "cClassTrib de outro CST": { ...TAXED_FULL, cClassTrib: "200028" },
  "cClassTrib fora da NF-e e vencido": withGroup("220", "220001", buildGIbsCbs()),
  "tributada, alíquotas de 2026": { ...TAXED_FULL },
  "tributada, alíquotas de 2027": { ...TAXED_FULL, inner: RATES_2027 },
  "tributada, alíquotas de 2027 em homologação": {
    ...TAXED_FULL,
    inner: RATES_2027,
    ide: "<tpAmb>2</tpAmb><finNFe>1</finNFe>",
  },
  "tributada, alíquota errada": {
    ...TAXED_FULL,
    inner: buildGIbsCbs({ ibsUfRate: "0.2000", ibsMunRate: "0.3000", cbsRate: "5.0000" }),
  },
  "devolução com alíquota errada": {
    ...TAXED_FULL,
    inner: buildGIbsCbs({ ibsUfRate: "0.2000", ibsMunRate: "0.3000", cbsRate: "5.0000" }),
    ide: purpose("4"),
  },
  "valores errados": {
    ...TAXED_FULL,
    inner: buildGIbsCbs({
      ibsUfValue: "2.00",
      ibsMunValue: "3.00",
      ibsValue: "4.00",
      cbsValue: "8.00",
    }),
  },
  "gRed, gDif e gDevTrib indevidos": {
    ...TAXED_FULL,
    inner: withSlices((rate) => dif("50.0000", "1.00") + dev("0.50") + red("60.0000", rate)),
  },
  "sem gRed": withGroup("200", "200028", buildGIbsCbs()),
  "gRed errado": withGroup("200", "200028", withSlices(() => red("50.0000", "0.9000"))),
  "sem gDif": withGroup("510", "510001", buildGIbsCbs()),
  "gDif errado": withGroup("510", "510001", withSlices(() => dif("40.0000", "7.00"))),
  "crédito presumido desconhecido": withGroup(
    "000",
    "000001",
    `${buildGIbsCbs()}<gCredPresOper><vBCCredPres>1000.00</vBCCredPres><cCredPres>99</cCredPres><gIBSCredPres><pCredPres>1.0000</pCredPres><vCredPres>0.50</vCredPres></gIBSCredPres></gCredPresOper>`,
  ),
  "redução da base": withGroup(
    "222",
    "222001",
    buildGIbsCbs().replace(
      "</vBC>",
      "</vBC><gRedBC><vRedBCIBS>100.00</vRedBCIBS><vRedBCCBS>100.00</vRedBCCBS></gRedBC>",
    ),
  ),
  "ALC e ZFM": withGroup("000", "000001", buildGIbsCbs({ extra: "<gALCZFMCBS/>" })),
  "suspensão com alíquota zero": withGroup(
    "550",
    "550001",
    buildGIbsCbs({
      ibsUfRate: "0.0000",
      ibsUfValue: "0.00",
      cbsRate: "0.0000",
      cbsValue: "0.00",
      extra: "<gTribRegular/>",
    }),
  ),
  "suspensão com alíquota cheia": withGroup(
    "550",
    "550001",
    buildGIbsCbs({ extra: "<gTribRegular/>" }),
  ),
  "compra da União": { ...TAXED_FULL, ide: gov("1", "39.7000") },
  "compra de Município, redutor errado": { ...TAXED_FULL, ide: gov("4", "10.0000") },
  "compra de consórcio": { ...TAXED_FULL, ide: gov("5", "39.7000") },
  "compra sem ente válido": { ...TAXED_FULL, ide: gov("9", "39.7000") },
  "sem total": { ...TAXED_FULL, total: "" },
  "totais zerados": { ...TAXED_FULL, total: EMPTY_TOTAL },
  "tags desconhecidas": {
    ...TAXED_FULL,
    inner: `${buildGIbsCbs()}<xNovo>1</xNovo>`,
    total: DEFAULT_TOTAL.replace("</IBSCBSTot>", "<gMono/><xNovo>1</xNovo></IBSCBSTot>"),
  },
  "Simples puro": {
    ...TAXED,
    emit: PURE,
    prod: ACTIVITY,
    inner: buildGTribSn(),
    total: `<IBSCBSTot>${buildSimplesTotal()}</IBSCBSTot>`,
  },
  "Simples puro com gIBSCBS": { ...TAXED_FULL, emit: PURE },
  "Simples puro sem IBS e com total errado": {
    ...TAXED,
    emit: PURE,
    prod: "<cAtivSN>77</cAtivSN>",
    inner: buildGTribSn({ ibsValue: null }),
    total: `<IBSCBSTot>${buildSimplesTotal("1.00", "7.00")}</IBSCBSTot>`,
  },
  "Simples puro sem total": { ...TAXED, emit: PURE, prod: ACTIVITY, inner: buildGTribSn() },
  "Simples puro, devolução": { ...TAXED, emit: PURE, ide: purpose("4"), inner: buildGTribSn() },
  "Simples puro, datas em conflito": {
    ...TAXED,
    emit: PURE,
    ide: "<dhSaiEnt>2027-03-01T10:00:00-03:00</dhSaiEnt><finNFe>1</finNFe>",
  },
  "Simples puro, CST sem tributação": { cst: "410", cClassTrib: "410005", emit: PURE },
  "Simples puro, CST inexistente": { cst: "999", cClassTrib: "999999", emit: PURE },
  "excesso de sublimite": {
    ...TAXED_FULL,
    emit: EXCESS,
    prod: ACTIVITY,
    inner: buildGIbsCbs() + buildGTribSn(),
  },
  "excesso de sublimite sem gTribSN": { ...TAXED_FULL, emit: EXCESS },
  "Simples híbrido": { ...TAXED_FULL, emit: HYBRID, prod: ACTIVITY },
  "Simples híbrido com gTribSN": {
    ...TAXED_FULL,
    emit: HYBRID,
    inner: buildGIbsCbs() + buildGTribSn(),
  },
  "Simples pendente sem gTribSN": { ...TAXED_FULL, emit: pending("2"), prod: ACTIVITY },
  "regime incoerente": { ...TAXED_FULL, emit: "<CRT>1</CRT><tpRegimeIBSCBS>2</tpRegimeIBSCBS>" },
  "regime normal com cAtivSN": { ...TAXED_FULL, prod: ACTIVITY },
  "total do Simples indevido": {
    ...TAXED_FULL,
    total: DEFAULT_TOTAL.replace("</IBSCBSTot>", `${buildSimplesTotal()}</IBSCBSTot>`),
  },
};

function buildNfeScenario(scenario: NfeScenario, date: string | null): string {
  const { isGroupMissing, cfop, ...options } = scenario;
  let xml = buildNfe({ ...options, issuedAt: date === null ? null : `${date}T12:00:00-03:00` });
  if (isGroupMissing) {
    xml = xml.replace(/<IBSCBS>.*<\/IBSCBS>/, "").replace(EMPTY_TOTAL, "");
  }
  return cfop === undefined ? xml : xml.replace("<CFOP>5102", `<CFOP>${cfop}`);
}

const NFSE_SCENARIOS: Readonly<Record<string, NfseOptions>> = {
  "válida, leiaute 1.01": { layout: "1.01" },
  "válida, leiaute 1.02": {},
  "redução de 60%": REDUCED_60,
  "redução ausente": { ...REDUCED_60, uf: {}, mun: {}, cbs: {} },
  "redução errada": {
    ...REDUCED_60,
    uf: { reduction: "50.00", effective: "0.09" },
    mun: { reduction: "50.00", effective: "0.09" },
    cbs: { reduction: "50.00", effective: "0.90" },
  },
  "redução indevida": {
    uf: { reduction: "60.00" },
    mun: { reduction: "60.00" },
    cbs: { reduction: "60.00" },
  },
  "sem o grupo": { declared: false, calculated: false },
  "sem os valores": { withTaxes: false },
  "sem códigos": { cst: null, cClassTrib: null },
  "códigos inexistentes": { cst: "999", cClassTrib: "999999" },
  "cClassTrib de outro CST": { cClassTrib: "200028" },
  "cClassTrib fora da NFS-e e vencido": { cst: "220", cClassTrib: "220001" },
  "alíquotas e valores errados": {
    uf: { rate: "0.20", value: "5.00" },
    mun: { rate: "0.30", value: "5.00" },
    cbs: { rate: "5.00", value: "5.00" },
    ibsTotal: "3.00",
    total: "900.00",
    base: "800.00",
  },
  "alíquota errada em homologação": { environment: "2", cbs: { rate: "5.00", value: "42.88" } },
  "sem tributação com valores": { cst: "410", cClassTrib: "410001" },
  "crédito presumido, diferimento e ZFM": {
    cbs: { deferral: "1.00" },
    extra: { declaredGroup: "<cCredPres>01</cCredPres>", declared: "<indZFMALC>1</indZFMALC>" },
  },
  "base com ajuste": { extra: { adjustment: "<vDedRed><vDR>10.00</vDR></vDedRed>" } },
  "saúde com NBS de fora do Anexo III": { ...REDUCED_60, cClassTrib: "200029", nbs: "114011600" },
  "saúde com NBS do Anexo III": { ...REDUCED_60, cClassTrib: "200029", nbs: "123012200" },
  "educação desportiva com outra NBS": { ...REDUCED_60, cClassTrib: "200041", nbs: "122051300" },
  "educação com NBS fora da lista incompleta": { ...REDUCED_60, nbs: "122051900" },
  "saúde com NBS em que as fontes divergem": {
    ...REDUCED_60,
    cClassTrib: "200029",
    nbs: "122011100",
  },
  "MEI, transcrita e avulsa": { simplesOption: "2", emissionType: "2", statusCode: "103" },
  "Simples, tomador e nota de crédito": { simplesOption: "3", issuerRole: "2", purpose: "1" },
};

describe("retrato do relatório", () => {
  it("fixtures", async () => {
    const audits = fs
      .readdirSync(FIXTURES_DIR)
      .filter((name) => name.endsWith(".xml"))
      .sort()
      .map((name) => ({
        name,
        result: auditXml(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8")),
      }));
    const batch = {
      ...buildBatchReport(
        audits.map(({ name, result }) => createInvoiceReportFromAudit(name, name, result)),
        "",
      ),
      coreVersion: "",
    };
    const lines = [
      ...audits.map(
        ({ name, result }) => `${name} | ${hash(serialize(result))} | ${summarize(result)}`,
      ),
      `lote em JSON | ${hash(formatReportAsJson(batch))}`,
      `lote em CSV | ${hash(formatReportAsCsv(batch))}`,
    ];
    await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot("snapshots/fixtures.txt");
  });

  it("cenários da NF-e por data de emissão", async () => {
    const lines = Object.entries(NFE_SCENARIOS).flatMap(([name, scenario]) => [
      name,
      ...describeByDate((date) => buildNfeScenario(scenario, date)),
    ]);
    await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot("snapshots/nfe-por-data.txt");
  });

  it("cenários da NFS-e por competência", async () => {
    const lines = Object.entries(NFSE_SCENARIOS).flatMap(([name, scenario]) => [
      name,
      ...describeByDate((date) => buildNfse({ ...scenario, competence: date })),
    ]);
    await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot("snapshots/nfse-por-data.txt");
  });
});
