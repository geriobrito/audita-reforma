import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  auditXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  describeCauseImpact,
  describeFindingComparison,
  getExpectedKind,
  groupByCause,
  sumItemTaxDifferences,
} from "../src/index.js";
import type { AuditFinding, AuditNotice, BatchInvoiceReport, FindingCause } from "../src/index.js";
import { CAUSE_LINKS } from "../src/rules/registry/cause-links.js";
import { getRuleEntryId } from "../src/rules/registry/create.js";
import { NFE_FINDINGS } from "../src/rules/registry/nfe-findings.js";
import { NFE_NOTICES } from "../src/rules/registry/nfe-notices.js";
import { NFSE_FINDINGS } from "../src/rules/registry/nfse-findings.js";
import { NFSE_NOTICES } from "../src/rules/registry/nfse-notices.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import { REDUCED_60, buildNfse } from "./nfse-builder.js";
import { NFE_FINDING_SCENARIOS } from "./registry/nfe-finding-scenarios.js";
import { NFE_NOTICE_SCENARIOS } from "./registry/nfe-notice-scenarios.js";
import { NFSE_FINDING_SCENARIOS, NFSE_NOTICE_SCENARIOS } from "./registry/nfse-scenarios.js";
import { PURE, TAXED, TAXED_FULL, nfe, withGroup, withSlices } from "./registry/scenario-parts.js";
import type { Scenario } from "./registry/scenario-parts.js";
import { dev, dif, loadFixture, red } from "./support/tax-adjustment-xml.js";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures",
);
const FIXTURES = fs.readdirSync(FIXTURES_DIR).filter((name) => name.endsWith(".xml"));
const SCENARIOS: Readonly<Record<string, Scenario>> = {
  ...NFE_FINDING_SCENARIOS,
  ...NFE_NOTICE_SCENARIOS,
  ...NFSE_FINDING_SCENARIOS,
  ...NFSE_NOTICE_SCENARIOS,
};
const DATES = ["2025-06-15", "2026-08-02", "2026-12-15", "2027-01-15", "2027-03-15", null];
const DEC_2026 = "2026-12-15";

const toInvoice = (xml: string): BatchInvoiceReport =>
  createInvoiceReportFromAudit("nota.xml", "nota.xml", auditXml(xml));
const ids = (occurrences: readonly (AuditFinding | AuditNotice)[]) =>
  occurrences.map((occurrence) => getRuleEntryId(occurrence));
const group = (xml: string) => groupByCause(toInvoice(xml));
const describeGroups = (xml: string) =>
  group(xml).causes.map(({ findings, notices }) => ids([...findings, ...notices]));

/** Causas que têm um achado de cada id, na mesma nota. */
function findCause(causes: readonly FindingCause[], id: string): FindingCause {
  const matches = causes.filter(({ findings }) => ids(findings).some((other) => other === id));
  expect(matches).toHaveLength(1);
  return matches[0]!;
}

const WITH_ALL_INPUTS: readonly (readonly [string, BatchInvoiceReport])[] = [
  ...FIXTURES.map((name) => [name, toInvoice(loadFixture(name))] as const),
  ...Object.entries(SCENARIOS).flatMap(([id, build]) =>
    DATES.map((date) => [`${id} em ${date}`, toInvoice(build(date))] as const),
  ),
];

describe("causas: nada some e nada soma duas vezes", () => {
  it("cada achado e cada aviso aparece uma única vez, na ordem da nota", () => {
    for (const [name, invoice] of WITH_ALL_INPUTS) {
      const { causes, otherNotices } = groupByCause(invoice);
      const findings = causes.flatMap((cause) => cause.findings);
      const notices = [...causes.flatMap((cause) => cause.notices), ...otherNotices];
      expect(findings, name).toHaveLength(invoice.findings.length);
      expect(new Set(findings), name).toEqual(new Set(invoice.findings));
      expect(notices, name).toHaveLength(invoice.notices.length);
      expect(new Set(notices), name).toEqual(new Set(invoice.notices));
      expect(
        causes.map(({ number }) => number),
        name,
      ).toEqual(causes.map((_, index) => index + 1));
      for (const cause of causes) {
        expect(cause.findings.length, name).toBeGreaterThan(0);
        for (const occurrence of [...cause.findings, ...cause.notices]) {
          expect(occurrence.itemNumber, name).toBe(cause.itemNumber);
        }
        const positions = cause.findings.map((finding) => invoice.findings.indexOf(finding));
        expect(positions, name).toEqual([...positions].sort((a, b) => a - b));
      }
    }
  });

  it("a soma das causas é o impacto da nota, líquido e absoluto", () => {
    let withImpact = 0;
    for (const [name, invoice] of WITH_ALL_INPUTS) {
      const impacts = groupByCause(invoice).causes.flatMap(({ impact }) => impact ?? []);
      withImpact += impacts.length;
      const total = {
        ibsDifferenceCents: 0n,
        cbsDifferenceCents: 0n,
        ibsAbsoluteDifferenceCents: 0n,
        cbsAbsoluteDifferenceCents: 0n,
      };
      for (const impact of impacts) {
        for (const key of Object.keys(total) as (keyof typeof total)[]) {
          total[key] += impact[key];
        }
      }
      expect(invoice, name).toMatchObject(total);
    }
    expect(withImpact).toBeGreaterThan(100);
  });

  it("toda causa com mais de uma ocorrência tem título; as outras, não", () => {
    for (const [name, invoice] of WITH_ALL_INPUTS) {
      for (const { title, findings, notices } of groupByCause(invoice).causes) {
        const isGroup = findings.length + notices.length > 1;
        expect(title !== null, `${name}: ${ids(findings).join()}`).toBe(isGroup);
      }
    }
  });
});

describe("causas: ligações iguais às do registro", () => {
  const entries: Readonly<Record<string, { readonly relatedTo?: readonly string[] }>> = {
    ...NFE_FINDINGS,
    ...NFE_NOTICES,
    ...NFSE_FINDINGS,
    ...NFSE_NOTICES,
  };
  const pair = (a: string, b: string) => [a, b].sort().join(" + ");

  /** Relações do registro que não viram uma causa só. */
  const NOT_GROUPED = [
    // O total da nota pode depender de vários itens.
    pair("CR006.undueSimplesTotal", "CR001.missing.gTribSN"),
    // Dois avisos, sem achado.
    pair("NFSE.freeTradeZone", "NFSE.unrecognizedTags"),
  ];
  const isSameFailure = (key: string) => {
    const [first = "", second = ""] = key.split(" + ");
    const condition = (id: string) => id.split(".").slice(2).join(".");
    return first !== second && condition(first) !== "" && condition(first) === condition(second);
  };

  const linked = new Set(
    [...CAUSE_LINKS].flatMap(([key, { related }]) =>
      related.map((other) => pair(key, other.replace(/^(NFE\.specialGroup):.*$/, "$1"))),
    ),
  );
  const registered = new Set(
    Object.entries(entries).flatMap(([id, { relatedTo = [] }]) =>
      relatedTo.map((other) => pair(id, other)),
    ),
  );

  it("todo par do registro está ligado, menos os da lista", () => {
    expect([...registered].filter((key) => !linked.has(key)).sort()).toEqual(
      [...NOT_GROUPED].sort(),
    );
  });

  it("fora do registro, só a mesma falha nas três parcelas do mesmo item", () => {
    const extra = [...linked].filter((key) => !registered.has(key));
    expect(extra.filter((key) => !isSameFailure(key))).toEqual([]);
    const conditions = new Set(extra.map((key) => key.split(" + ")[0]!.split(".")[2]));
    expect([...conditions].sort()).toEqual([
      "missingDeferral",
      "missingReduction",
      "refund",
      "undueDeferral",
      "undueReduction",
      "wrongReduction",
    ]);
  });

  it("todo id ligado existe no registro", () => {
    for (const [key, { related }] of CAUSE_LINKS) {
      for (const id of [key, ...related]) {
        expect(entries).toHaveProperty([id.replace(/:.*$/, "")]);
      }
    }
  });

  it("os títulos descrevem o fato, sem prometer resultado", () => {
    for (const { title } of CAUSE_LINKS.values()) {
      expect(title).not.toMatch(/econom|crédito|restitu|recuper|corrig|causou|culpa/i);
    }
  });
});

describe("causas: o que se junta", () => {
  const SLICES = ["CR004.gCBS", "CR005.gIBSUF", "CR005.gIBSMun"] as const;

  it("redução ausente: uma causa, e só o valor soma", () => {
    const { causes } = group(loadFixture("nfe-reducao-ausente.xml"));
    expect(causes).toHaveLength(1);
    expect(causes[0]).toMatchObject({
      number: 1,
      title: "Redução de alíquota ausente",
      itemNumber: 1,
      severity: "error",
      notices: [],
      impact: {
        ibsDifferenceCents: 120n,
        cbsDifferenceCents: 1080n,
        ibsAbsoluteDifferenceCents: 120n,
        cbsAbsoluteDifferenceCents: 1080n,
      },
    });
    expect(causes[0]!.findings).toHaveLength(5);
  });

  it.each([
    ["nfe-reducao-divergente.xml", "Redução de alíquota diferente da tabela oficial", 5],
    ["nfe-reducao-indevida.xml", "Redução de alíquota não admitida pelo CST", 5],
    ["nfe-devolucao-tributo-indevida.xml", "Devolução de tributo proibida na NF-e", 5],
    ["nfe-diferimento-indevido.xml", "Diferimento não admitido pelo CST", 2],
    ["nfe-cr002-cst-invalido.xml", "CST fora da tabela oficial e cClassTrib de outro CST", 2],
    ["nfse-cr102-cst-inexistente.xml", "CST fora da tabela oficial e cClassTrib de outro CST", 2],
  ])("%s: %s", (fixture, title, count) => {
    const { causes } = group(loadFixture(fixture));
    expect(causes.map((cause) => [cause.title, cause.findings.length])).toEqual([[title, count]]);
  });

  it("diferimento ausente: uma causa nas três parcelas, sem impacto", () => {
    const { causes } = group(loadFixture("nfe-diferimento-ausente.xml"));
    expect(causes).toHaveLength(1);
    expect(causes[0]).toMatchObject({ title: "Diferimento ausente", impact: null });
    expect(ids(causes[0]!.findings)).toEqual(SLICES.map((slice) => `${slice}.missingDeferral`));
  });

  it("alíquota efetiva e valor do diferimento errados: uma causa por parcela, com o valor", () => {
    const { causes } = group(
      nfe(
        withGroup(
          "510",
          "510001",
          withSlices(() => dif("40.0000", "7.00")),
        ),
      )(DEC_2026),
    );
    for (const cause of causes.filter(({ title }) => title !== null)) {
      const slices = new Set(ids(cause.findings).map((id) => id!.split(".")[1]));
      expect(slices.size).toBe(1);
    }
    const cbs = findCause(causes, "CR004.gCBS.wrongDeferral");
    expect(ids(cbs.findings)).toContain("CR004.gCBS.value");
    const value = cbs.findings.find((finding) => getRuleEntryId(finding) === "CR004.gCBS.value")!;
    const deferral = cbs.findings.find(
      (finding) => getRuleEntryId(finding) === "CR004.gCBS.wrongDeferral",
    )!;
    // vDif tem diferença própria, mas ela já se reflete no imposto.
    expect(deferral.differenceCents).toBeDefined();
    expect(cbs.impact?.cbsDifferenceCents).toBe(BigInt(value.differenceCents!));
  });

  it("duas falhas no mesmo valor: um grupo, com o valor contado uma vez", () => {
    const right = nfe({
      ...TAXED_FULL,
      inner: withSlices((rate) => dev("0.50") + red("60.0000", rate)),
    })(DEC_2026);
    const wrong = right.replace("<vCBS>9.00", "<vCBS>3.10");
    expect(wrong).not.toBe(right);

    const invoice = toInvoice(wrong);
    const { causes } = groupByCause(invoice);
    const cause = findCause(causes, "CR004.gCBS.undueReduction");
    expect(findCause(causes, "CR004.gCBS.refund")).toBe(cause);
    expect(cause.title).toBe(
      "Redução de alíquota não admitida pelo CST, alíquota efetiva diferente da recalculada e devolução de tributo proibida na NF-e",
    );
    expect(cause.impact?.cbsDifferenceCents).toBe(-590n);
    expect(cause.impact).toEqual(sumItemTaxDifferences(invoice.findings));

    // Com o valor certo, nada liga uma falha à outra.
    const separate = group(right).causes;
    expect(findCause(separate, "CR004.gCBS.refund")).not.toBe(
      findCause(separate, "CR004.gCBS.undueReduction"),
    );
  });

  it("CST e cClassTrib ausentes ou inexistentes", () => {
    for (const [codes, title] of [
      [{ cst: "", cClassTrib: "" }, "CST ausente e cClassTrib ausente"],
      [
        { cst: "999", cClassTrib: "999999" },
        "CST fora da tabela oficial e cClassTrib fora da tabela oficial",
      ],
    ] as const) {
      const nfeCause = group(nfe(codes)(DEC_2026)).causes[0]!;
      expect(nfeCause).toMatchObject({ title, impact: null });
      const nfseCodes =
        codes.cst === "" ? { cst: null, cClassTrib: null } : { cst: "999", cClassTrib: "999999" };
      const nfseCause = findCause(
        group(buildNfse({ ...nfseCodes, competence: DEC_2026 })).causes,
        codes.cst === "" ? "CR102.missing" : "CR102.unknown",
      );
      expect(nfseCause).toMatchObject({ title, itemNumber: null, impact: null });
    }
  });

  it("NFS-e sem a redução: uma causa nas três parcelas", () => {
    const { causes } = group(
      buildNfse({ ...REDUCED_60, uf: {}, mun: {}, cbs: {}, competence: DEC_2026 }),
    );
    expect(causes).toHaveLength(1);
    expect(causes[0]).toMatchObject({
      title: "Redução de alíquota ausente",
      itemNumber: null,
      impact: { ibsDifferenceCents: 52n, cbsDifferenceCents: 463n },
    });
    expect(causes[0]!.findings).toHaveLength(5);
  });

  it("aviso ligado entra na causa como não conferido, só com o mesmo grupo", () => {
    const { causes, otherNotices } = group(
      nfe(withGroup("410", "410001", "<gTransfCred/><gALCZFMCBS/>"))(DEC_2026),
    );
    const cause = findCause(causes, "CR001.undue.gTransfCred");
    expect(cause.title).toBe("Grupo gTransfCred informado sem previsão");
    expect(cause.notices.map((notice) => notice.group)).toEqual(["gTransfCred"]);
    expect(otherNotices.map((notice) => notice.group)).not.toContain("gTransfCred");
  });

  it("aviso causado pelo CST, pela falta de gTribSN ou pelo crédito presumido desconhecido", () => {
    const unknownCst = group(
      nfe({ cst: "999", cClassTrib: "999999", emit: PURE })("2027-03-15"),
    ).causes;
    expect(ids(findCause(unknownCst, "CR002.unknown").notices)).toEqual([
      "CR001.simplesUnknownCst",
    ]);

    const missingSimples = group(loadFixture("nfe-simples-puro-com-regime-regular.xml"));
    expect(missingSimples.causes[0]).toMatchObject({
      title: "Grupo do Simples Nacional (gTribSN) ausente",
      impact: null,
    });
    expect(ids(missingSimples.causes[0]!.notices)).toEqual(["CR001.unexpectedRegularGroup"]);

    const credit = SCENARIOS["CR005.unknownPresumedCredit"]!(DEC_2026).replace(
      /<vIBS>[^<]*/,
      "<vIBS>9.00",
    );
    const ibsTotal = findCause(group(credit).causes, "CR005.vIBS");
    expect(ids(ibsTotal.notices)).toEqual(["CR005.unknownPresumedCredit"]);
    expect(ibsTotal.impact).not.toBeNull();
  });
});

describe("causas: o que fica separado", () => {
  it("a mesma falha em itens diferentes", () => {
    const item = /<det nItem="1">.*<\/det>/s;
    const xml = loadFixture("nfe-reducao-ausente.xml");
    const det = item.exec(xml)![0];
    const { causes } = group(xml.replace(det, det + det.replace('nItem="1"', 'nItem="2"')));
    const reductions = causes.filter(({ title }) => title === "Redução de alíquota ausente");
    expect(reductions.map(({ itemNumber }) => itemNumber)).toEqual([1, 2]);
  });

  it("valor recalculado sobre a alíquota ou a base informada", () => {
    expect(describeGroups(buildNfse({ base: "500.00", competence: DEC_2026 }))).toEqual([
      ["CR104.gCBS.value"],
      ["CR105.gIBSUF.value"],
      ["CR108.vBC"],
    ]);
    const wrongRates = describeGroups(SCENARIOS["CR007.pCBS"]!(DEC_2026));
    expect(wrongRates).toContainEqual(["CR007.pCBS"]);
    expect(wrongRates).toContainEqual(["CR004.gCBS.value"]);
  });

  it("valores errados nas parcelas, sem outra falha", () => {
    const groups = describeGroups(SCENARIOS["CR004.gCBS.value"]!(DEC_2026));
    expect(groups.every((findings) => findings.length === 1)).toBe(true);
    expect(groups.length).toBeGreaterThanOrEqual(3);
  });

  it("total da nota e falha do item", () => {
    const xml = buildNfe({
      ...TAXED,
      emit: PURE,
      issuedAt: "2027-03-15T12:00:00-03:00",
      inner: buildGIbsCbs(),
      total: loadFixture("nfe-cr006-total-divergente.xml").match(/<IBSCBSTot>.*<\/IBSCBSTot>/s)![0],
    });
    for (const cause of group(xml).causes) {
      const rules = new Set(cause.findings.map(({ ruleCode }) => ruleCode));
      expect(rules.has("CR006") && rules.size > 1).toBe(false);
    }
  });

  it("avisos sem achado não viram causa", () => {
    const invoice = toInvoice(SCENARIOS["NFSE.freeTradeZone"]!(DEC_2026));
    expect(invoice.notices.length).toBeGreaterThan(0);
    expect(groupByCause(invoice)).toEqual({ causes: [], otherNotices: invoice.notices });
  });

  it("achado copiado perde a ligação e vira causa própria", () => {
    const invoice = toInvoice(loadFixture("nfe-reducao-ausente.xml"));
    const copied = { ...invoice, findings: invoice.findings.map((finding) => ({ ...finding })) };
    const { causes } = groupByCause(copied);
    expect(causes).toHaveLength(5);
    expect(causes.every(({ title }) => title === null)).toBe(true);
  });
});

describe("causas: impacto", () => {
  it("nota com ocorrências omitidas não mostra impacto por causa", () => {
    const invoice = toInvoice(loadFixture("nfe-reducao-ausente.xml"));
    const [cut] = buildBatchReport([invoice], "", 2).invoices;
    expect(cut!.omittedOccurrences).toBe(3);
    const { causes } = groupByCause(cut!);
    expect(causes).toHaveLength(1);
    expect(causes[0]!.impact).toBeNull();
    expect(describeCauseImpact(causes[0]!, cut!.omittedOccurrences)).toBe(
      "Diferença em reais desta causa não calculada: a nota tem ocorrências sem detalhe.",
    );
    expect(cut!.cbsDifferenceCents).toBe(1080n);
  });

  it("diferenças que se anulam aparecem sem compensar", () => {
    const impact = {
      ibsDifferenceCents: -500n,
      cbsDifferenceCents: 500n,
      ibsAbsoluteDifferenceCents: 500n,
      cbsAbsoluteDifferenceCents: 500n,
    };
    expect(describeCauseImpact({ impact }, 0)).toBe(
      "Diferença entre o destacado e o recalculado: IBS -R$ 5,00 | CBS +R$ 5,00 | Total R$ 0,00 (sem compensar: R$ 10,00)",
    );
    expect(describeCauseImpact({ impact: null }, 0)).toBe(
      "Esta causa não entra na soma do impacto em reais.",
    );
  });
});

describe("causas: esperado ou critério", () => {
  it("só as regras de CST, cClassTrib e NBS trazem critério", () => {
    for (const [name, { findings }] of WITH_ALL_INPUTS) {
      for (const finding of findings) {
        const isCode = /^CR(?:(?:0|1)0[23]|109)$/.test(finding.ruleCode);
        expect(getExpectedKind(finding), name).toBe(isCode ? "criterion" : "value");
      }
    }
  });

  it("rótulos e diferença", () => {
    const [cst] = toInvoice(loadFixture("nfe-cr002-cst-invalido.xml")).findings;
    expect(describeFindingComparison(cst!)).toMatchObject({
      expectedLabel: "A regra aceita",
      expected: cst!.expected,
      difference: "não se aplica",
    });
    const [reduction, value] = toInvoice(loadFixture("nfe-reducao-ausente.xml")).findings;
    expect(describeFindingComparison(reduction!)).toMatchObject({
      expectedLabel: "Esperado",
      found: "ausente",
      difference: "não se aplica",
    });
    expect(describeFindingComparison(value!)).toEqual({
      expectedLabel: "Esperado",
      expected: "R$ 7,20",
      found: "R$ 18,00",
      difference: "+R$ 10,80",
    });
  });
});

/**
 * Retrato das causas nas fixtures com divergência. Mudança proposital: rode este arquivo com -u,
 * confira a diferença linha a linha e explique o motivo no commit.
 */
describe("retrato das causas", () => {
  it("fixtures", async () => {
    const lines = [...FIXTURES].sort().flatMap((name) => {
      const invoice = toInvoice(loadFixture(name));
      const { causes } = groupByCause(invoice);
      return causes.length === 0
        ? []
        : [
            `${name} | achados: ${invoice.findingsCount} | causas: ${causes.length}`,
            ...causes.flatMap((cause) => [
              `  ${cause.number} | ${cause.itemNumber === null ? "nota" : `item ${cause.itemNumber}`} | ${cause.title ?? "sem título"} | ${describeCauseImpact(cause, 0)}`,
              ...cause.findings.map((finding) => {
                const { expectedLabel, expected, found, difference } =
                  describeFindingComparison(finding);
                return `    ${getRuleEntryId(finding)} | ${expectedLabel}: ${expected} | Encontrado: ${found} | Diferença: ${difference}`;
              }),
              ...cause.notices.map(
                (notice) => `    não conferido: ${getRuleEntryId(notice)} | ${notice.group}`,
              ),
            ]),
          ];
    });
    await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot("snapshots/causas.txt");
  });
});
