import { describe, expect, it } from "vitest";
import { auditNfeXml, createInvoiceReportFromAudit } from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import { loadFixture } from "./support/tax-adjustment-xml.js";

const VALID = loadFixture("nfe-valida.xml");

/** Inclui gRedBC no primeiro item de nfe-valida (base de R$ 100,00) e troca o que mais mudar. */
function auditWithGroup(
  group: string,
  replacements: readonly (readonly [string, string])[] = [],
): AuditResult {
  let xml = VALID.replace("<vBC>100.00</vBC>", `<vBC>100.00</vBC>${group}`);
  for (const [from, to] of replacements) {
    expect(xml).toContain(from);
    xml = xml.replace(from, to);
  }
  return auditNfeXml(xml);
}

const group = (ibs: string | null, cbs: string | null) =>
  `<gRedBC>${ibs !== null ? `<vRedBCIBS>${ibs}</vRedBCIBS>` : ""}${cbs !== null ? `<vRedBCCBS>${cbs}</vRedBCCBS>` : ""}</gRedBC>`;
const IBS_VALUES = [
  ["<vIBSUF>0.10</vIBSUF>", "<vIBSUF>0.05</vIBSUF>"],
  ["<vIBS>0.10</vIBS>", "<vIBS>0.05</vIBS>"],
  ["<vIBSUF>0.18</vIBSUF>", "<vIBSUF>0.13</vIBSUF>"],
  ["<vIBS>0.18</vIBS>", "<vIBS>0.13</vIBS>"],
] as const;
const CBS_VALUES = [
  ["<vCBS>0.90</vCBS>", "<vCBS>0.45</vCBS>"],
  ["<vCBS>1.62</vCBS>", "<vCBS>1.17</vCBS>"],
] as const;

const statuses = (result: AuditResult) => result.taxes.map(({ status }) => status);
const invoiceStatus = (result: AuditResult) =>
  createInvoiceReportFromAudit("a.xml", "a.xml", result).status;

describe("redução da base de cálculo (gRedBC) não conferida (issue #60)", () => {
  it("redução nos dois tributos e contas corretas: um aviso, com os valores", () => {
    const result = auditWithGroup(group("50.00", "50.00"), [...IBS_VALUES, ...CBS_VALUES]);
    expect(result.findings).toEqual([]);
    expect(result.notices).toEqual([
      {
        code: "NOT_CHECKED",
        itemNumber: 1,
        group: "gRedBC",
        message:
          "Item 1: redução da base de cálculo (gRedBC) não conferida. A NT 2025.002 só a admite na venda ou revenda de bens de capital usados, e o valor depende de dados da nota de aquisição (LC 214/2025, arts. 406 e 407). O imposto foi recalculado com a redução informada na nota (IBS: R$ 50,00; CBS: R$ 50,00).",
        action:
          "Confirme se é venda ou revenda de bem de capital usado e compare a redução com os dados da nota de aquisição.",
      },
    ]);
    expect(invoiceStatus(result)).toBe("nao_conferido");
    expect(statuses(result)).toEqual(["nao_conferido_parcial", "nao_conferido_parcial"]);
  });

  it("redução em um tributo só: o aviso fica nele", () => {
    const onlyIbs = auditWithGroup(group("50.00", null), IBS_VALUES);
    expect(onlyIbs.findings).toEqual([]);
    expect(onlyIbs.notices.map(({ tax }) => tax)).toEqual(["IBS"]);
    expect(onlyIbs.notices[0]?.message).toContain(
      "O valor do IBS foi recalculado com a redução informada na nota (IBS: R$ 50,00).",
    );
    expect(statuses(onlyIbs)).toEqual(["nao_conferido_parcial", "conforme"]);

    const onlyCbs = auditNfeXml(loadFixture("nfe-reducao-base-informada.xml"));
    expect(onlyCbs.findings).toEqual([]);
    expect(onlyCbs.notices.map(({ group: name, tax }) => `${name} ${tax}`)).toEqual(["gRedBC CBS"]);
    expect(onlyCbs.notices[0]?.message).toContain("(gRedBC) da CBS não conferida");
    expect(onlyCbs.notices[0]?.message).toContain("(CBS: R$ 6.000,00)");
    expect(statuses(onlyCbs)).toEqual(["conforme", "nao_conferido_parcial"]);
  });

  it.each([
    ["vazio", "<gRedBC/>"],
    ["com valor zero", group("0.00", "0.00")],
  ])("grupo %s: avisa e diz que a base usada foi a cheia", (_, xml) => {
    const result = auditWithGroup(xml);
    expect(result.findings).toEqual([]);
    expect(result.notices).toHaveLength(1);
    expect(result.notices[0]).not.toHaveProperty("tax");
    expect(result.notices[0]?.message).toContain("recalculado com a base cheia");
    expect(invoiceStatus(result)).toBe("nao_conferido");
  });

  it("redução maior que a base: mantém os erros de valor, junto com o aviso", () => {
    const result = auditWithGroup(group("500.00", "500.00"));
    expect(result.findings.map(({ ruleCode, field }) => `${ruleCode} ${field.split(".").at(-1)}`)).toEqual([
      "CR004 vCBS",
      "CR005 vIBSUF",
    ]);
    expect(result.notices.map(({ group: name }) => name)).toEqual(["gRedBC"]);
  });

  it("um aviso por item", () => {
    const xml = VALID.replace(/<vBC>[\d.]+<\/vBC>/g, (base) => `${base}<gRedBC/>`);
    expect(auditNfeXml(xml).notices.map(({ itemNumber }) => itemNumber)).toEqual([1, 2]);
  });

  it("não diz que recalculou um tributo que ficou fora do recálculo", () => {
    const zfm = ["<vCBS>0.90</vCBS>", "<gALCZFMCBS></gALCZFMCBS><vCBS>0.90</vCBS>"] as const;
    const message = (result: AuditResult) =>
      result.notices.find(({ group: name }) => name === "gRedBC")?.message;

    expect(message(auditWithGroup(group(null, "50.00"), [zfm]))).toMatch(
      /Redução informada na nota: CBS: R\$ 50,00\.$/,
    );
    expect(message(auditWithGroup(group("50.00", "50.00"), [zfm, ...IBS_VALUES]))).toContain(
      "O valor do IBS foi recalculado com",
    );
    expect(message(auditWithGroup("<gRedBC/>", [zfm]))).toMatch(/não traz valor de redução\.$/);
  });

  it("nota sem gRedBC não recebe o aviso", () => {
    expect(auditNfeXml(VALID).notices).toEqual([]);
  });
});
