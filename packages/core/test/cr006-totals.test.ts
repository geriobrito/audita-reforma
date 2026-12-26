import { describe, expect, it } from "vitest";
import { auditNfeXml, getFindingScope } from "../src/index.js";
import type { AuditFinding } from "../src/index.js";
import { DEFAULT_TOTAL, EMPTY_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";

const TAXED = { cst: "000", cClassTrib: "000001", inner: buildGIbsCbs() };
const EXEMPT = { cst: "410", cClassTrib: "410001" };
const REVERSED = { cst: "410", cClassTrib: "410030" };

function reversal(ibs: string, cbs: string): string {
  return `<gEstornoCred><vIBSEstCred>${ibs}</vIBSEstCred><vCBSEstCred>${cbs}</vCBSEstCred></gEstornoCred>`;
}

function cr006Of(options: NfeOptions): readonly AuditFinding[] {
  return auditNfeXml(buildNfe(options)).findings.filter((finding) => finding.ruleCode === "CR006");
}

describe("CR006 — IBSCBSTot ausente", () => {
  it.each<[string, NfeOptions]>([
    ["item tributado", { ...TAXED, total: "" }],
    ["item não tributado (CST 410)", { ...EXEMPT, total: "" }],
  ])("%s: rejeição 1119", (_label, options) => {
    const findings = cr006Of(options);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ field: "IBSCBSTot", found: "ausente" });
    expect(findings[0]?.rejection).toMatchObject({ code: "1119", rule: "W34-20" });
  });

  it("não exige o total quando nenhum item tem IBSCBS", () => {
    const xml = buildNfe({ ...EXEMPT, total: "" }).replace(/<IBSCBS>.*<\/IBSCBS>/, "");
    const findings = auditNfeXml(xml).findings.filter((finding) => finding.ruleCode === "CR006");
    expect(findings).toEqual([]);
  });
});

describe("CR006 — IBSCBSTot vazio ou incompleto", () => {
  it("grupo vazio com item tributado: cada total com soma diferente de zero é achado", () => {
    const findings = cr006Of({ ...TAXED, total: EMPTY_TOTAL });
    expect(
      findings.map(({ field, found, foundCents, expectedCents, differenceCents }) => ({
        field,
        found,
        foundCents,
        expectedCents,
        differenceCents,
      })),
    ).toEqual(
      [
        { field: "IBSCBSTot.gIBS.gIBSUF.vIBSUF", expectedCents: 100 },
        { field: "IBSCBSTot.gIBS.vIBS", expectedCents: 100 },
        { field: "IBSCBSTot.gCBS.vCBS", expectedCents: 900 },
      ].map(({ field, expectedCents }) => ({
        field,
        found: "ausente",
        foundCents: 0,
        expectedCents,
        differenceCents: -expectedCents,
      })),
    );
    expect(findings[0]?.message).toContain("ausente em IBSCBSTot");
  });

  it("aponta só o grupo que falta", () => {
    const withoutCbs = DEFAULT_TOTAL.replace(/<gCBS>.*<\/gCBS>/, "");
    expect(cr006Of({ ...TAXED, total: withoutCbs }).map((finding) => finding.field)).toEqual([
      "IBSCBSTot.gCBS.vCBS",
    ]);
  });

  it("aceita o grupo vazio quando a soma dos itens é zero", () => {
    expect(cr006Of({ ...EXEMPT, total: EMPTY_TOTAL })).toEqual([]);
  });
});

describe("CR006 — estorno de crédito (gEstornoCred)", () => {
  it("aceita total igual à soma dos itens", () => {
    const inner = reversal("10.00", "20.00");
    expect(cr006Of({ ...REVERSED, inner, total: `<IBSCBSTot>${inner}</IBSCBSTot>` })).toEqual([]);
  });

  it("aponta diferença de 1 centavo em cada tributo, com a rejeição própria", () => {
    const findings = cr006Of({
      ...REVERSED,
      inner: reversal("10.00", "20.00"),
      total: `<IBSCBSTot>${reversal("10.01", "19.99")}</IBSCBSTot>`,
    });
    expect(findings.map((finding) => [finding.field, finding.differenceCents])).toEqual([
      ["IBSCBSTot.gEstornoCred.vIBSEstCred", 1],
      ["IBSCBSTot.gEstornoCred.vCBSEstCred", -1],
    ]);
    expect(findings[0]?.rejection?.code).toBe("1176");
    expect(findings[1]?.rejection?.code).toBe("1177");
  });

  it("aponta estorno do item sem o grupo no total, e o contrário", () => {
    const inner = reversal("10.00", "0.00");
    expect(cr006Of({ ...REVERSED, inner }).map((finding) => finding.found)).toEqual(["ausente"]);
    expect(
      cr006Of({ ...EXEMPT, total: `<IBSCBSTot>${inner}</IBSCBSTot>` }).map((f) => f.expectedCents),
    ).toEqual([0]);
  });
});

describe("totais reconhecidos, mas não conferidos", () => {
  it("gMono sem o grupo em nenhum item gera um aviso no documento", () => {
    const { notices } = auditNfeXml(
      buildNfe({ ...EXEMPT, total: "<IBSCBSTot><gMono/></IBSCBSTot>" }),
    );
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ itemNumber: null, group: "gIBSCBSMono" });
  });

  it("não repete o aviso quando o item tem o grupo", () => {
    const { notices } = auditNfeXml(
      buildNfe({
        cst: "620",
        cClassTrib: "620001",
        inner: "<gIBSCBSMono/>",
        total: "<IBSCBSTot><gMono/></IBSCBSTot>",
      }),
    );
    expect(notices.map((notice) => notice.itemNumber)).toEqual([1]);
  });
});

describe("CR006 — totais sem regra de validação", () => {
  const withTotal = (from: string, to: string) => {
    const total = DEFAULT_TOTAL.replace(from, to);
    expect(total).not.toBe(DEFAULT_TOTAL);
    return auditNfeXml(buildNfe({ ...TAXED, total }));
  };

  it.each([
    [
      "IBSCBSTot.vBCIBSCBS",
      ["<vBCIBSCBS>1000.00", "<vBCIBSCBS>999.00"],
      { expectedCents: 100_000, foundCents: 99_900, differenceCents: -100 },
      "este total é facultativo",
    ],
    [
      "IBSCBSTot.gIBS.vCredPresCondSus",
      ["0.00</vCredPresCondSus></gIBS>", "5.00</vCredPresCondSus></gIBS>"],
      { expectedCents: 0, foundCents: 500, differenceCents: 500 },
      "nenhuma regra de validação da NT 2025.002",
    ],
    [
      "IBSCBSTot.gCBS.vCredPresCondSus",
      ["0.00</vCredPresCondSus></gCBS>", "5.00</vCredPresCondSus></gCBS>"],
      { expectedCents: 0, foundCents: 500, differenceCents: 500 },
      "nenhuma regra de validação da NT 2025.002",
    ],
  ] as const)("%s: aviso com os valores e o motivo", (field, [from, to], cents, reason) => {
    const { findings, summary, taxes } = withTotal(from, to);
    expect(summary).toMatchObject({ errorCount: 0, warningCount: 1, isValid: true });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ field, severity: "warning", ...cents });
    expect(findings[0]).not.toHaveProperty("rejection");
    expect(findings[0]?.message).toContain("É aviso, e não erro, porque");
    expect(findings[0]?.message).toContain(reason);
    expect(findings[0]?.action).toMatch(/^Confira os itens\. Se estiverem certos, corrija o total/);
    // O imposto foi recalculado, mas o aviso impede dizer que está conforme.
    const { tax: reached } = getFindingScope(findings[0]!);
    for (const { tax, status, recalculatedCents } of taxes) {
      const isReached = reached === null || reached === tax;
      expect(status).toBe(isReached ? "nao_conferido_parcial" : "conforme");
      expect(recalculatedCents).not.toBeNull();
    }
  });

  it("o total com regra de validação continua erro", () => {
    const { findings } = withTotal("<vCBS>9.00", "<vCBS>8.00");
    expect(findings).toMatchObject([{ field: "IBSCBSTot.gCBS.vCBS", severity: "error" }]);
    expect(findings[0]?.message).not.toContain("É aviso");
  });
});
