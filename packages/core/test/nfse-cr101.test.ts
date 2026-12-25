import { describe, expect, it } from "vitest";
import { auditNfseXml } from "../src/index.js";
import { buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

const WITHOUT_GROUP: NfseOptions = { declared: false, calculated: false };
const audit = (options: NfseOptions) => auditNfseXml(buildNfse({ ...WITHOUT_GROUP, ...options }));

describe("CR101 — falta do destaque na NFS-e", () => {
  it.each(["1.01", "1.02"] as const)("aponta a falta do grupo no leiaute %s", (layout) => {
    const { findings, notices, taxes, summary } = audit({ layout });
    expect(notices).toEqual([]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleCode: "CR101",
      severity: "error",
      itemNumber: null,
      field: "IBSCBS",
      found: "ausente",
    });
    expect(findings[0]?.message).toContain("Contraria a legislação");
    expect(findings[0]?.message).toContain("em 2026, a falta do grupo não gera rejeição");
    expect(summary).toMatchObject({
      checkedItems: 1,
      errorCount: 1,
      isValid: false,
    });
    expect(taxes.map(({ status }) => status)).toEqual(["divergencia", "divergencia"]);
  });

  it("só cita a regra E0855 no leiaute que a tem", () => {
    const noteOf = (layout: "1.01" | "1.02") =>
      audit({ layout }).findings[0]?.legalBasis.technicalNote;
    expect(noteOf("1.02")).toContain("E0855");
    expect(noteOf("1.01")).not.toContain("E0855");
  });

  it.each([
    ["2026-09-30", 0, 1],
    ["2026-10-01", 1, 0],
    ["2026-12-31", 1, 0],
  ])("competência %s: %i erro e %i aviso", (competence, errors, notices) => {
    const result = audit({ competence });
    expect(result.findings).toHaveLength(errors);
    expect(result.notices).toHaveLength(notices);
  });

  it.each([
    ["serviço da lista", "170101", ["CR101", "~dCompet", "~dCompet", "~dCompet"]],
    ["outros serviços (99.01)", "990101", ["~IBSCBS", "~dCompet", "~dCompet", "~dCompet"]],
    ["bens imateriais (99.02)", "990201", ["~IBSCBS", "~dCompet", "~dCompet", "~dCompet"]],
    [
      "imóveis (99.03)",
      "990301",
      ["~cTribNac", "~dCompet, ~cTribNac", "~dCompet, ~cTribNac", "~dCompet, ~cTribNac"],
    ],
    ["bens móveis (99.04)", "990401", ["~IBSCBS", "~dCompet", "~dCompet", "~dCompet"]],
    [
      "condomínio (99.05)",
      "990501",
      ["~cTribNac", "~dCompet, ~cTribNac", "~dCompet, ~cTribNac", "~dCompet, ~cTribNac"],
    ],
  ])("%s em 31/12/2026, 01/01, 28/02 e 01/03/2027", (_label, serviceCode, expected) => {
    const outcomes = ["2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01"].map((competence) => {
      const { findings, notices } = audit({ serviceCode, competence });
      return [
        ...findings.map(({ ruleCode }) => ruleCode),
        ...notices.map(({ group }) => `~${group}`),
      ].join(", ");
    });
    expect(outcomes).toEqual(expected);
  });

  it("usa a competência, e não a data de emissão", () => {
    const issuedAt = "2026-10-05T09:00:00-04:00";
    expect(audit({ competence: "2026-09-30", issuedAt }).findings).toEqual([]);
  });

  it.each<[string, NfseOptions, string]>([
    ["homologação", { environment: "2" }, "ambiente de produção"],
    ["código de serviço inválido", { serviceCode: "1701" }, "cTribNac"],
    ["subitem 1.03", { serviceCode: "010301" }, "01/03/2027"],
    ["subitem 1.05", { serviceCode: "010501" }, "01/03/2027"],
    ["subitem 1.09", { serviceCode: "010901" }, "01/03/2027"],
    ["subitem 16.01", { serviceCode: "160101" }, "01/03/2027"],
    ["outros serviços (99.01)", { serviceCode: "990101" }, "em 01/01/2027 para os demais serviços"],
    [
      "bens imateriais (99.02)",
      { serviceCode: "990201" },
      "só começa em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 27/2026)",
    ],
    [
      "bens móveis (99.04)",
      { serviceCode: "990401" },
      "só começa em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 27/2026)",
    ],
    ["subitem 99 desconhecido", { serviceCode: "999901" }, "só começa em 2027"],
    ["serviço bancário", { serviceCode: "150101" }, "DeRE"],
    ["plano de saúde", { serviceCode: "042201" }, "DeRE"],
    ["loteria", { serviceCode: "190101" }, "DeRE"],
    ["intermediação", { serviceCode: "100501" }, "plataforma digital"],
    ["com intermediário", { intermediary: true }, "plataforma digital"],
  ])("%s: aviso, nunca erro", (_label, options, reason) => {
    const { findings, notices, taxes } = audit(options);
    expect(findings).toEqual([]);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ code: "NOT_CHECKED", group: "IBSCBS" });
    expect(notices[0]?.message).toContain("A exigência não foi conferida");
    expect(notices[0]?.message).toContain(reason);
    expect(taxes.map(({ status }) => status)).toEqual(["nao_conferido", "nao_conferido"]);
  });

  it("emitente pessoa física: aviso, porque pode ser nanoempreendedor", () => {
    const xml = buildNfse(WITHOUT_GROUP).replace(
      "<emit><CNPJ>00000000000191</CNPJ>",
      "<emit><CPF>00000000191</CPF>",
    );
    const { findings, notices } = auditNfseXml(xml);
    expect(findings).toEqual([]);
    expect(notices[0]?.message).toContain("nanoempreendedora");
  });

  it("aponta CST tributado sem os valores calculados", () => {
    for (const options of [{ calculated: false }, { withTaxes: false }]) {
      const { findings } = auditNfseXml(buildNfse(options));
      expect(findings).toHaveLength(1);
      expect(findings[0]).toMatchObject({
        ruleCode: "CR101",
        found: "sem os valores",
      });
    }
  });

  it("não exige valores de CST sem tributação", () => {
    const { findings } = auditNfseXml(
      buildNfse({ cst: "410", cClassTrib: "410001", withTaxes: false }),
    );
    expect(findings.filter(({ ruleCode }) => ruleCode === "CR101")).toEqual([]);
  });
});
