import { describe, expect, it } from "vitest";
import {
  auditXml,
  createInvoiceReportFromAudit,
  groupByCause,
  sumItemTaxDifferences,
} from "../../src/index.js";
import type { AuditFinding } from "../../src/index.js";
import { getRuleEntryId } from "../../src/rules/registry/create.js";
import { NFE_FINDINGS } from "../../src/rules/registry/nfe-findings.js";
import type { NfeFindingId } from "../../src/rules/registry/nfe-findings.js";
import { NFE_NOTICES } from "../../src/rules/registry/nfe-notices.js";
import { NFSE_FINDINGS } from "../../src/rules/registry/nfse-findings.js";
import { NFSE_NOTICES } from "../../src/rules/registry/nfse-notices.js";
import type { FindingEntry, NoticeEntry } from "../../src/rules/registry/types.js";
import type { EntryPeriodId } from "../../src/rules/registry/windows.js";
import { NFE_FINDING_SCENARIOS } from "./nfe-finding-scenarios.js";

const ENTRIES = Object.entries<FindingEntry<EntryPeriodId>>({ ...NFE_FINDINGS, ...NFSE_FINDINGS });

describe("gravidade dos achados", () => {
  // Que a gravidade do relatório é a do registro, em cada data, coverage.test.ts confere.
  it("a lista de avisos só muda de propósito", () => {
    const warnings = ENTRIES.filter(([, { outcome }]) => outcome === "warning");
    expect(warnings.map(([id]) => id)).toEqual([
      "CR001.undueIbsCbs",
      "CR002.expired",
      "CR003.expired",
      "CR006.IBSCBSTot.vBCIBSCBS",
      "CR006.IBSCBSTot.gIBS.vCredPresCondSus",
      "CR006.IBSCBSTot.gCBS.vCredPresCondSus",
      "CR102.expired",
      "CR103.expired",
      "CR106.vTotNF",
      "CR109.healthNbs",
      "CR109.sportsEducationNbs",
    ]);
  });
});

describe("natureza dos avisos NOT_CHECKED", () => {
  // Que a natureza do relatório é a do registro, coverage.test.ts confere.
  it("a lista dos que apontam algo na nota só muda de propósito", () => {
    const entries = Object.entries<NoticeEntry<EntryPeriodId>>({ ...NFE_NOTICES, ...NFSE_NOTICES });
    const warnings = entries.filter(([, { outcome }]) => outcome === "warning");
    expect(entries).toHaveLength(114);
    expect(warnings.map(([id]) => id)).toEqual([
      "NFE.regimeConflict",
      "CR001.lossDebitNote",
      "CR001.meiGuidance",
      "CR001.meiWaiver",
      "CR001.unexpectedSimplesGroup",
      "CR001.simplesIbsMissing",
      "CR001.simplesIbsUnexpected",
      "CR001.unexpectedRegularGroup",
      "CR001.unexpectedActivityCode",
      "CR001.missingActivityCode",
      "CR001.incompatibleSimplesCode",
      "CR001.inconsistentRegime",
      "CR007.govReductionMismatch",
      "CR007.excessCbs",
      "CR007.accepted2027Rate",
      "CR007.govPurchaseRate",
      "CR007.zfmCbsRate",
      "CR007.regularTaxationRate",
      "CR007.nonStandardRate",
      "CR007.testEnvironmentCbs2027",
      "CR007.rate2025",
      "CR007.transitionIbsRate",
      "NFSE.regimeConflict",
      "NFSE.specificRegimeRate",
      "NFSE.untaxedValue",
      "NFSE.negativeBase",
      "NFSE.pisCofinsConflict",
    ]);
  });
});

describe("notas antes da vigência (decisão G4)", () => {
  const listSince = (period: EntryPeriodId) =>
    ENTRIES.filter(([, { errorSince }]) => errorSince === period).map(([id]) => id as NfeFindingId);
  const JANUARY = listSince("lawEffective");
  const FEBRUARY = listSince("ntFebruary2026");

  const auditAt = (id: NfeFindingId, date: string | null) => {
    const result = auditXml(NFE_FINDING_SCENARIOS[id](date));
    return createInvoiceReportFromAudit("nota.xml", "nota.xml", result);
  };
  const findAt = (id: NfeFindingId, date: string | null): AuditFinding => {
    const found = auditAt(id, date).findings.filter((item) => getRuleEntryId(item) === id);
    expect(found, `${id} em ${date}`).toHaveLength(1);
    return found[0]!;
  };
  const NO_LEGAL_VALUE =
    " É aviso, e não erro, porque a nota é anterior a 01/01/2026: segundo a NT 2025.002, o preenchimento do IBS e da CBS era facultativo e sem valor jurídico para os novos tributos.";
  const NOT_IN_PRODUCTION =
    " É aviso, e não erro, porque a regra da NT 2025.002 que confere este ponto só entrou em produção em 02/02/2026, depois da emissão da nota.";
  const withoutDate = (since: string) =>
    ` É aviso, e não erro, porque a nota não tem data de emissão válida, e este ponto só é erro em nota emitida a partir de ${since}.`;

  it("são 60 entradas: 52 desde 01/01/2026 e 8 desde 02/02/2026", () => {
    expect(JANUARY).toHaveLength(52);
    expect(JANUARY).toEqual(expect.arrayContaining(["CR002.missing", "CR003.missing"]));
    expect(FEBRUARY).toEqual([
      "CR001.missing.gAjusteCompet",
      "CR001.missing.gCredPresIBSZFM",
      "CR001.missing.gEstornoCred",
      "CR001.undue.gAjusteCompet",
      "CR001.undue.gCredPresIBSZFM",
      "CR001.undue.gEstornoCred",
      "CR006.IBSCBSTot.gEstornoCred.vIBSEstCred",
      "CR006.IBSCBSTot.gEstornoCred.vCBSEstCred",
    ]);
  });

  it("todo erro que aparece em qualquer data está na lista", () => {
    const isUndated = ({ outcome, validity }: FindingEntry<EntryPeriodId>) =>
      outcome === "error" && validity.applied === "always";
    const outside = Object.entries<FindingEntry<EntryPeriodId>>(NFE_FINDINGS).filter(
      ([, entry]) => isUndated(entry) && entry.errorSince === undefined,
    );
    expect(outside.map(([id]) => id)).toEqual([]);
  });

  describe.each([
    ...JANUARY.map((id) => [id, "01/01/2026", null] as const),
    ...FEBRUARY.map((id) => [id, "02/02/2026", NOT_IN_PRODUCTION] as const),
  ])("%s, erro desde %s", (id, since, januaryReason) => {
    const reference = findAt(id, "2026-02-02");

    it.each([
      ["2025-12-31", NO_LEGAL_VALUE],
      ["2026-01-01", januaryReason],
      ["2026-02-01", januaryReason],
      ["2026-02-02", null],
      [null, withoutDate(since)],
    ])("em %s", (date, reason) => {
      const finding = findAt(id, date);
      expect(finding.severity).toBe(reason === null ? "error" : "warning");
      // O motivo entra no fim da mensagem; o problema e os números são os mesmos.
      expect(finding.message).toBe(`${reference.message}${reason ?? ""}`);
      expect(finding.message).not.toMatch(/Contraria a legislação/);
      const { expected, found, expectedCents, foundCents, differenceCents } = reference;
      expect(finding).toMatchObject({ expected, found });
      expect([finding.expectedCents, finding.foundCents, finding.differenceCents]).toEqual([
        expectedCents,
        foundCents,
        differenceCents,
      ]);
      // Só o erro soma no impacto.
      const amounts = Object.values(sumItemTaxDifferences([finding]));
      const isSummed = reason === null && NFE_FINDINGS[id].impact === "summed";
      expect(amounts.some((cents) => cents !== 0n)).toBe(isSummed);
    });

    it.each(["2025-12-31", "2026-01-01", "2026-02-01", "2026-02-02", null])(
      "em %s, a soma das causas é o impacto da nota",
      (date) => {
        const invoice = auditAt(id, date);
        const total = {
          ibsDifferenceCents: 0n,
          cbsDifferenceCents: 0n,
          ibsAbsoluteDifferenceCents: 0n,
          cbsAbsoluteDifferenceCents: 0n,
        };
        for (const { impact } of groupByCause(invoice).causes) {
          for (const key of Object.keys(total) as (keyof typeof total)[]) {
            total[key] += impact?.[key] ?? 0n;
          }
        }
        expect(invoice).toMatchObject(total);
        if (date === null || date < "2026-01-01") {
          expect(Object.values(total)).toEqual([0n, 0n, 0n, 0n]);
        }
      },
    );
  });
});
