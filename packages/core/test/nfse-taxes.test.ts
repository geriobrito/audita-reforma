import { describe, expect, it } from "vitest";
import { getAllClassTribs } from "@audita-reforma/dados";
import { auditNfseXml, getFindingScope, getNoticeKind } from "../src/index.js";
import { NFE_NOTICES } from "../src/rules/registry/nfe-notices.js";
import { NFSE_NOTICES } from "../src/rules/registry/nfse-notices.js";
import { REDUCED_60, buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

const audit = (options: NfseOptions) => auditNfseXml(buildNfse(options));
const summarize = ({ findings }: ReturnType<typeof audit>) =>
  findings.map(({ ruleCode, field }) => `${ruleCode} ${field}`);

describe("nota certa", () => {
  it.each<[string, NfseOptions]>([
    ["leiaute 1.01", { layout: "1.01" }],
    ["leiaute 1.02", {}],
    ["redução de 60%", REDUCED_60],
    ["redução de 60% no 1.01", { layout: "1.01", ...REDUCED_60 }],
    ["valor a um centavo do recálculo", { cbs: { value: "7.73" } }],
    ["redução zero em CST sem redução", { cbs: { reduction: "0.00" } }],
  ])("%s: sem achado, com IBS e CBS conformes", (_label, options) => {
    const { findings, notices, taxes } = audit(options);
    expect(findings).toEqual([]);
    expect(notices).toEqual([]);
    expect(taxes.map(({ status }) => status)).toEqual(["conforme", "conforme"]);
  });

  it("recalcula sobre a base informada", () => {
    const { taxes } = audit({});
    expect(taxes[0]).toMatchObject({ tax: "IBS", declaredCents: 86n, recalculatedCents: 86n });
    expect(taxes[1]).toMatchObject({ tax: "CBS", declaredCents: 772n, recalculatedCents: 772n });
  });
});

describe("CR104 — CBS da NFS-e", () => {
  it("aponta valor errado, com a diferença em centavos", () => {
    const { findings, taxes } = audit({ cbs: { value: "8.72" } });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleCode: "CR104",
      field: "IBSCBS.totCIBS.gCBS.vCBS",
      expectedCents: 772,
      foundCents: 872,
      differenceCents: 100,
    });
    expect(findings[0]?.legalBasis.technicalNote).toContain("regra E1582");
    expect(taxes.map(({ status }) => status)).toEqual(["conforme", "divergencia"]);
  });

  it("aceita um centavo de diferença e aponta dois", () => {
    expect(audit({ cbs: { value: "7.71" } }).findings).toEqual([]);
    expect(audit({ cbs: { value: "7.70" } }).findings).toHaveLength(1);
  });

  it.each<[string, NfseOptions, string, string]>([
    ["ausente", { ...REDUCED_60, cbs: { effective: "0.36", value: "3.09" } }, "ausente", "E1551"],
    [
      "diferente da tabela",
      { ...REDUCED_60, cbs: { reduction: "50.00", effective: "0.45", value: "3.09" } },
      "50,0000%",
      "E1553",
    ],
    [
      "indevida",
      { cbs: { reduction: "60.00", effective: "0.36", value: "7.72" } },
      "60,0000%",
      "E1550",
    ],
  ])("aponta redução %s", (_label, options, found, rule) => {
    const { findings } = audit(options);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ field: "IBSCBS.valores.fed.pRedAliqCBS", found });
    expect(findings[0]?.rejection?.code).toBe(rule);
  });

  it("aponta o valor quando a redução errada muda o imposto", () => {
    const result = audit({ cbs: { reduction: "60.00", effective: "0.36", value: "3.09" } });
    expect(summarize(result)).toEqual([
      "CR104 IBSCBS.valores.fed.pRedAliqCBS",
      "CR104 IBSCBS.totCIBS.gCBS.vCBS",
    ]);
  });

  it("falta da redução com alíquota cheia: aponta a redução e o valor, uma vez cada", () => {
    const { uf, mun, ...codes } = REDUCED_60;
    expect(summarize(audit({ ...codes, uf: uf!, mun: mun!, cbs: { value: "7.72" } }))).toEqual([
      "CR104 IBSCBS.valores.fed.pRedAliqCBS",
      "CR104 IBSCBS.totCIBS.gCBS.vCBS",
    ]);
  });

  it("aponta alíquota efetiva errada sem repetir o erro do valor", () => {
    const { findings } = audit({ cbs: { effective: "0.80" } });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      field: "IBSCBS.valores.fed.pAliqEfetCBS",
      expected: "0,9000%",
      found: "0,8000%",
    });
  });
});

describe("CR105 — IBS da NFS-e", () => {
  it("aponta o IBS estadual e o municipal separados", () => {
    const result = audit({ uf: { value: "1.86" }, mun: { value: "0.50" }, ibsTotal: "2.36" });
    expect(summarize(result)).toEqual([
      "CR105 IBSCBS.totCIBS.gIBS.gIBSUFTot.vIBSUF",
      "CR105 IBSCBS.totCIBS.gIBS.gIBSMunTot.vIBSMun",
    ]);
    expect(result.taxes.map(({ status }) => status)).toEqual(["divergencia", "conforme"]);
  });

  it("aponta redução indevida em cada parcela, com a regra dela", () => {
    const { findings } = audit({
      uf: { reduction: "10.00", effective: "0.09" },
      mun: { reduction: "10.00", effective: "0.00" },
    });
    expect(findings.map(({ legalBasis }) => legalBasis.technicalNote)).toEqual([
      expect.stringContaining("E1540"),
      expect.stringContaining("E1545"),
    ]);
  });
});

describe("CR107 — alíquotas de 2026", () => {
  it("aponta as três alíquotas e calcula com a informada", () => {
    const result = audit({
      uf: { rate: "0.05", value: "0.43" },
      mun: { rate: "0.05", value: "0.43" },
      ibsTotal: "0.86",
      cbs: { rate: "8.80", value: "75.46" },
    });
    expect(summarize(result).sort()).toEqual([
      "CR107 IBSCBS.valores.fed.pCBS",
      "CR107 IBSCBS.valores.mun.pIBSMun",
      "CR107 IBSCBS.valores.uf.pIBSUF",
    ]);
    const cbs = result.findings.find(({ field }) => field.endsWith("pCBS"));
    expect(cbs).toMatchObject({ expected: "0,9000%", found: "8,8000%" });
    expect(cbs?.legalBasis.technicalNote).toContain("E1558");
    expect(getFindingScope(cbs!)).toEqual({ tax: "CBS", isDocumentWide: false });
  });

  const WRONG_CBS: NfseOptions = { cbs: { rate: "5.00", value: "42.88" } };

  it.each(["010001", "010002"])(
    "regime específico (%s): aviso, com prevista e informada",
    (code) => {
      const { findings, notices, taxes } = audit({ cst: "010", cClassTrib: code, ...WRONG_CBS });
      expect(findings).toEqual([]);
      expect(notices).toHaveLength(1);
      expect(notices[0]).toMatchObject({ kind: "warning", group: "pCBS", tax: "CBS" });
      expect(notices[0]?.message).toBe(
        `Alíquota nominal da CBS (5,0000%) diferente da prevista (0,9000%: LC 214/2025, art. 346). Em 2026, a lei aplica essa alíquota também aos regimes específicos (LC 214/2025, art. 348, III, "b"). É aviso, e não erro, porque a tabela oficial não traz a alíquota do cClassTrib ${code}, que não usa a padrão. O valor do imposto foi calculado com a alíquota informada na nota.`,
      );
      expect(taxes.map(({ status }) => status)).toEqual(["conforme", "aviso"]);
    },
  );

  it("regime específico com redução (011003): aviso", () => {
    const { findings, notices } = audit({
      ...REDUCED_60,
      cst: "011",
      cClassTrib: "011003",
      cbs: { rate: "5.00", reduction: "60.00", effective: "2.00", value: "17.15" },
    });
    expect(findings).toEqual([]);
    expect(notices.map(({ kind, group }) => `${kind} ${group}`)).toEqual(["warning pCBS"]);
  });

  it.each<[string, NfseOptions]>([
    ["regra comum", {}],
    ["regime específico", { cst: "010", cClassTrib: "010002" }],
  ])("homologação, %s: não conferido", (_label, options) => {
    const { findings, notices, taxes } = audit({ ...options, environment: "2", ...WRONG_CBS });
    expect(findings).toEqual([]);
    expect(notices.map(getNoticeKind)).toEqual(["unchecked"]);
    expect(notices[0]?.message).toContain("A nota não é do ambiente de produção.");
    expect(taxes[1]?.status).toBe("nao_conferido_parcial");
  });

  it("alíquota fixa (art. 485), que a tabela não admite na NFS-e: não conferido", () => {
    const { findings, notices } = audit({ cst: "220", cClassTrib: "220001", ...WRONG_CBS });
    expect(new Set(findings.map(({ ruleCode }) => ruleCode))).toEqual(new Set(["CR103"]));
    expect(notices.map(getNoticeKind)).toEqual(["unchecked"]);
  });

  it("os tipos de alíquota uniforme da tabela são só de regimes específicos (arts. 172 a 307)", () => {
    const uniform = getAllClassTribs().filter(({ rateType }) => rateType.startsWith("Uniforme"));
    expect(uniform.length).toBeGreaterThan(0);
    for (const { code, legalBasis } of uniform) {
      const article = Number(/^Arts?\. (\d+)/.exec(legalBasis.lc214Article ?? "")?.[1]);
      expect(article, code).toBeGreaterThanOrEqual(172);
      expect(article, code).toBeLessThanOrEqual(307);
    }
  });

  it("a NF-e com código sem alíquota padrão recebe a mesma natureza: aviso", () => {
    expect(NFE_NOTICES["CR007.nonStandardRate"].outcome).toBe("warning");
    expect(NFSE_NOTICES["NFSE.specificRegimeRate"].outcome).toBe("warning");
  });

  it("não repete a alíquota quando o código já é inválido", () => {
    const result = audit({ cst: "999", cbs: { rate: "5.00", value: "42.88" } });
    expect(result.findings.map(({ ruleCode }) => ruleCode)).toEqual(["CR102", "CR103"]);
    expect(result.taxes.map(({ status }) => status)).toEqual([
      "divergencia_parcial",
      "divergencia_parcial",
    ]);
  });
});

describe("o que a nota não permite recalcular", () => {
  const WRONG: NfseOptions = { cbs: { value: "1.00" } };
  it.each<[string, NfseOptions, string]>([
    ["diferimento informado", { cbs: { value: "1.00", deferral: "6.72" } }, "pDif"],
    ["tributação regular", { ...WRONG, cst: "550", cClassTrib: "550016" }, "gTribRegular"],
    [
      "tributação regular declarada",
      { ...WRONG, extra: { declaredGroup: "<gTribRegular/>" } },
      "gTribRegular",
    ],
    [
      "Zona Franca de Manaus",
      { layout: "1.01", ...WRONG, extra: { declared: "<indZFMALC>1</indZFMALC>" } },
      "indZFMALC",
    ],
  ])("%s: aviso, sem achado", (_label, options, group) => {
    const { findings, notices, taxes } = audit(options);
    expect(findings).toEqual([]);
    expect(notices.map((notice) => notice.group)).toContain(group);
    expect(taxes[1]).toMatchObject({ status: "nao_conferido", recalculatedCents: null });
  });

  it("confere o IBS mesmo com a CBS não conferida", () => {
    const { taxes } = audit({
      layout: "1.01",
      extra: { declared: "<indZFMALC>1</indZFMALC>" },
    });
    expect(taxes.map(({ status }) => status)).toEqual(["nao_conferido_parcial", "nao_conferido"]);
  });

  it("avisa crédito presumido e estorno de crédito, e confere o resto", () => {
    const presumed = audit({ extra: { declaredGroup: "<cCredPres>01</cCredPres>" } });
    expect(presumed.notices.map(({ group }) => group)).toEqual(["cCredPres"]);
    expect(presumed.taxes[0]?.status).toBe("nao_conferido_parcial");
    const reversal = audit({ cst: "410", cClassTrib: "410026", withTaxes: false });
    expect(reversal.notices.map(({ group }) => group)).toEqual(["cClassTrib"]);
  });
});

describe("CST sem tributação", () => {
  const UNTAXED: NfseOptions = { cst: "410", cClassTrib: "410001" };

  it("sem valores, não há o que apontar", () => {
    expect(audit({ ...UNTAXED, withTaxes: false })).toMatchObject({ findings: [], notices: [] });
  });

  it("com valores zerados, fica conforme", () => {
    const zero = { rate: "0.00", value: "0.00" };
    const { findings, notices, taxes } = audit({ ...UNTAXED, uf: zero, mun: zero, cbs: zero });
    expect({ findings, notices }).toEqual({ findings: [], notices: [] });
    expect(taxes.map(({ status }) => status)).toEqual(["conforme", "conforme"]);
  });

  it("com imposto maior que zero, avisa", () => {
    const { findings, notices } = audit(UNTAXED);
    expect(findings).toEqual([]);
    expect(notices.map(({ group }) => group)).toEqual(["gIBSCBS"]);
    expect(notices[0]?.message).toContain("IBS ou CBS maior que zero");
  });
});
