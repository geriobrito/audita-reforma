import { describe, expect, it } from "vitest";
import { CLASS_TRIB_ENTRIES } from "@audita-reforma/dados";
import { auditXml, calculateIbsCbs } from "../../src/index.js";
import type { AuditFinding, CalculatorInput } from "../../src/index.js";
import { calculateExpectedTaxCents } from "../../src/money.js";
import { buildNfe } from "../nfe-builder.js";
import { buildNfse } from "../nfse-builder.js";
import { red } from "../support/tax-adjustment-xml.js";

/**
 * Calculadora × auditor: nota sintética com os valores da calculadora não pode receber achado de
 * código, alíquota, valor ou total.
 */

type Calculation = Extract<ReturnType<typeof calculateIbsCbs>, { status: "calculated" }>;

function calculate(input: Pick<CalculatorInput, "date" | "classTribCode" | "operationCents">) {
  const result = calculateIbsCbs({ regime: "regular", excludedCents: 0, ...input });
  return result.status === "calculated" ? result : null;
}

const money = (cents: number): string => `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
const percent = (scale4: number, decimals = 4): string =>
  `${Math.trunc(scale4 / 10_000)}.${String(scale4 % 10_000).padStart(4, "0").slice(0, decimals)}`;

function buildNfeWith(code: string, date: string, result: Calculation, cbsCents?: number): string {
  const hasReduction = code.startsWith("200");
  const cbs = money(cbsCents ?? result.cbs.valueCents);
  const reduction = (tax: Calculation["cbs"]): string =>
    hasReduction ? red(percent(tax.reductionScale4), percent(tax.effectiveRateScale4)) : "";
  const { ibsUf, ibsMun, ibsCents, baseCents } = result;
  const inner =
    `<gIBSCBS><vBC>${money(baseCents)}</vBC>` +
    `<gIBSUF><pIBSUF>${percent(ibsUf.nominalRateScale4)}</pIBSUF>${reduction(ibsUf)}<vIBSUF>${money(ibsUf.valueCents)}</vIBSUF></gIBSUF>` +
    `<gIBSMun><pIBSMun>${percent(ibsMun.nominalRateScale4)}</pIBSMun>${reduction(ibsMun)}<vIBSMun>${money(ibsMun.valueCents)}</vIBSMun></gIBSMun>` +
    `<vIBS>${money(ibsCents)}</vIBS>` +
    `<gCBS><pCBS>${percent(result.cbs.nominalRateScale4)}</pCBS>${reduction(result.cbs)}<vCBS>${cbs}</vCBS></gCBS></gIBSCBS>` +
    (code === "200054" ? "<gEstornoCred><vIBSEstCred>0.00</vIBSEstCred><vCBSEstCred>0.00</vCBSEstCred></gEstornoCred>" : "");
  const zero = "<vDif>0.00</vDif><vDevTrib>0.00</vDevTrib>";
  const noCredit = "<vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus>";
  const total =
    `<IBSCBSTot><vBCIBSCBS>${money(baseCents)}</vBCIBSCBS>` +
    `<gIBS><gIBSUF>${zero}<vIBSUF>${money(ibsUf.valueCents)}</vIBSUF></gIBSUF>` +
    `<gIBSMun>${zero}<vIBSMun>${money(ibsMun.valueCents)}</vIBSMun></gIBSMun>` +
    `<vIBS>${money(ibsCents)}</vIBS>${noCredit}</gIBS><gCBS>${zero}<vCBS>${cbs}</vCBS>${noCredit}</gCBS></IBSCBSTot>`;
  return buildNfe({
    cst: code.slice(0, 3),
    cClassTrib: code,
    issuedAt: `${date}T12:00:00-04:00`,
    inner,
    total,
  });
}

const describeFindings = (findings: readonly AuditFinding[]): readonly string[] =>
  findings.map(({ ruleCode, field, message }) => `${ruleCode} ${field}: ${message}`);

const listCodes = (document: "nfe" | "nfse"): readonly string[] =>
  CLASS_TRIB_ENTRIES.filter(
    ({ code, documents }) =>
      documents[document] &&
      calculate({ date: "2026-12-15", classTribCode: code, operationCents: 100_000 }) !== null,
  ).map(({ code }) => code);

const NFE_CODES = listCodes("nfe");
const NFSE_CODES = listCodes("nfse");

describe("calculadora × auditor", () => {
  it("a comparação cobre todos os códigos calculados que a NF-e ou a NFS-e aceita", () => {
    expect([NFE_CODES.length, NFSE_CODES.length]).toEqual([35, 36]);
  });

  it.each(["2026-12-15", "2027-02-15", "2027-03-15"])("NF-e de %s", (date) => {
    for (const code of NFE_CODES) {
      // O segundo valor é empate de meio centavo na CBS e no IBS estadual de 2026.
      for (const operationCents of [85_750, 2_500, 123_456_789]) {
        const result = calculate({ date, classTribCode: code, operationCents })!;
        const { findings } = auditXml(buildNfeWith(code, date, result));
        expect(describeFindings(findings), `${code}, ${operationCents}`).toEqual([]);
      }
    }
  });

  it("NFS-e de 2026, com os valores fora da base", () => {
    for (const code of NFSE_CODES) {
      const result = calculateIbsCbs({
        date: "2026-12-15",
        regime: "regular",
        classTribCode: code,
        operationCents: 100_000,
        // ISS, PIS e Cofins da nota sintética padrão.
        excludedCents: 14_250,
      }) as Calculation;
      const slice = (tax: Calculation["cbs"]) => ({
        rate: percent(tax.nominalRateScale4, 2),
        ...(code.startsWith("200") ? { reduction: percent(tax.reductionScale4, 2) } : {}),
        effective: percent(tax.effectiveRateScale4, 2),
        value: money(tax.valueCents),
      });
      const { findings } = auditXml(
        buildNfse({
          cst: code.slice(0, 3),
          cClassTrib: code,
          base: money(result.baseCents),
          uf: slice(result.ibsUf),
          mun: slice(result.ibsMun),
          cbs: slice(result.cbs),
          ibsTotal: money(result.ibsCents),
        }),
      );
      expect(describeFindings(findings), code).toEqual([]);
    }
  });

  it("a comparação acusa valor dois centavos acima da calculadora", () => {
    const date = "2026-12-15";
    const result = calculate({ date, classTribCode: "000001", operationCents: 85_750 })!;
    const xml = buildNfeWith("000001", date, result, result.cbs.valueCents + 2);
    expect(auditXml(xml).findings).toMatchObject([{ ruleCode: "CR004", severity: "error" }]);
  });

  it("no empate, a calculadora segue a Receita e o auditor continua arredondando para cima", () => {
    const result = calculate({ date: "2026-12-15", classTribCode: "000001", operationCents: 2_500 })!;
    const auditedCents = calculateExpectedTaxCents({
      baseCents: 2_500,
      baseReductionCents: 0,
      effectiveRateScale4: 9_000,
      deferralCents: 0,
      refundCents: 0,
    });
    expect([result.cbs.valueCents, auditedCents]).toEqual([22, 23]);
  });

  it("fora do empate, os dois chegam ao mesmo centavo; no empate, a diferença é de um", () => {
    let ties = 0;
    for (let operationCents = 100; operationCents <= 1_000_000; operationCents += 100) {
      const { cbs } = calculate({ date: "2026-12-15", classTribCode: "000001", operationCents })!;
      const auditedCents = calculateExpectedTaxCents({
        baseCents: operationCents,
        baseReductionCents: 0,
        effectiveRateScale4: cbs.effectiveRateScale4,
        deferralCents: 0,
        refundCents: 0,
      });
      const difference = auditedCents - cbs.valueCents;
      expect([0, 1]).toContain(difference);
      ties += difference;
    }
    expect(ties).toBe(500);
  });
});
