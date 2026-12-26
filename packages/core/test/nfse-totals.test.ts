import { describe, expect, it } from "vitest";
import { auditNfseXml } from "../src/index.js";
import { DEFAULT_PIS_COFINS, buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

const audit = (options: NfseOptions) => auditNfseXml(buildNfse(options));
const pisCofins = (changes: Readonly<Record<string, string | null>>): string =>
  Object.entries(changes).reduce(
    (xml, [tag, value]) =>
      xml.replace(
        new RegExp(`<${tag}>[^<]*</${tag}>`),
        value === null ? "" : `<${tag}>${value}</${tag}>`,
      ),
    DEFAULT_PIS_COFINS,
  );

describe("CR106 — totais da NFS-e", () => {
  it("aponta vIBSTot diferente da soma, com tolerância de um centavo", () => {
    expect(audit({ ibsTotal: "0.87" }).findings).toEqual([]);
    const { findings, taxes } = audit({ ibsTotal: "0.88" });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleCode: "CR106",
      field: "IBSCBS.totCIBS.gIBS.vIBSTot",
      expectedCents: 86,
      foundCents: 88,
      differenceCents: 2,
      severity: "error",
    });
    expect(findings[0]?.legalBasis.technicalNote).toContain("regra E1556");
    expect(taxes.map(({ status }) => status)).toEqual(["divergencia", "conforme"]);
  });

  it("compara o total da nota com o valor líquido, sem tolerância", () => {
    const { findings, summary } = audit({ net: "1000.00", total: "1000.01" });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleCode: "CR106",
      field: "IBSCBS.totCIBS.vTotNF",
      expectedCents: 100_000,
      foundCents: 100_001,
      differenceCents: 1,
    });
    expect(findings[0]?.rejection?.code).toBe("E1555");
    // Só o Anexo I prevê a igualdade: é aviso, com o motivo.
    expect(findings[0]?.severity).toBe("warning");
    expect(findings[0]?.message).toContain("É aviso, e não erro, porque só o Anexo I da NFS-e");
    expect(summary).toMatchObject({ errorCount: 0, warningCount: 1, isValid: true });
  });

  it("confere o total da nota sem tributação", () => {
    const { findings } = audit({
      cst: "410",
      cClassTrib: "410001",
      withTaxes: false,
      total: "900.00",
    });
    expect(findings.map(({ ruleCode }) => ruleCode)).toEqual(["CR106"]);
  });
});

describe("CR108 — base de cálculo da NFS-e", () => {
  it("aponta base que não exclui ISS, PIS e COFINS, sem erro no imposto", () => {
    const { findings } = audit({
      base: "1000.00",
      uf: { value: "1.00" },
      cbs: { value: "9.00" },
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleCode: "CR108",
      field: "IBSCBS.valores.vBC",
      expectedCents: 85_750,
      foundCents: 100_000,
      differenceCents: 14_250,
    });
    expect(findings[0]?.message).toContain("não entra no impacto em reais");
    expect(findings[0]?.legalBasis.technicalNote).toContain("regra E1530");
  });

  it.each<[string, NfseOptions]>([
    ["desconto incondicional", { unconditionalDiscount: "100.00", base: "757.50" }],
    ["PIS e COFINS sem débito", { base: "950.00", pisCofins: "<CST>06</CST>" }],
    ["serviço sem ISS por não incidência", { iss: null, issTaxationType: "4", base: "907.50" }],
  ])("aceita %s", (_label, options) => {
    const { findings, notices } = audit({
      ...options,
      uf: { value: (Number(options.base) / 1000).toFixed(2) },
      cbs: { value: ((Number(options.base) * 9) / 1000).toFixed(2) },
    });
    expect({ findings, notices }).toEqual({ findings: [], notices: [] });
  });

  it.each<[string, NfseOptions, string]>([
    [
      "dedução",
      { layout: "1.01", extra: { adjustment: "<vDedRed><vDR>1.00</vDR></vDedRed>" } },
      "dedução, repasse, reembolso",
    ],
    ["ISS ausente", { iss: null }, "não traz o valor do ISS"],
    ["PIS e COFINS ausentes", { pisCofins: null }, "não traz o PIS e a COFINS"],
    ["CST 00", { pisCofins: "<CST>00</CST>" }, "não permite afirmar"],
    [
      "isento com valor",
      { pisCofins: pisCofins({ CST: "07" }) },
      "não gera débito, mas a nota informa valores",
    ],
    ["retido", { pisCofins: pisCofins({ tpRetPisCofins: "3" }) }, "retenção de PIS ou COFINS"],
    ["retenção ausente", { pisCofins: pisCofins({ tpRetPisCofins: null }) }, "os devidos ou os"],
    ["COFINS sem valor", { pisCofins: pisCofins({ vCofins: null }) }, "falta o valor"],
    ["descontos maiores que o serviço", { unconditionalDiscount: "900.00" }, "passam do valor"],
  ])("%s: aviso, com o imposto recalculado sobre a base informada", (_label, options, reason) => {
    // Base errada de propósito: sem certeza, não vira erro.
    const { findings, notices, taxes } = audit({
      ...options,
      base: "500.00",
      uf: { value: "0.50" },
      cbs: { value: "4.50" },
    });
    expect(findings).toEqual([]);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ code: "NOT_CHECKED", group: "vBC" });
    expect(notices[0]?.message).toContain(reason);
    // Só os descontos maiores que o serviço são problema da nota; no resto, falta dado para a base.
    const status = reason === "passam do valor" ? "aviso" : "nao_conferido_parcial";
    expect(taxes.map((tax) => tax.status)).toEqual([status, status]);
  });
});
