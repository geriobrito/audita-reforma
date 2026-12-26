import { describe, expect, it, vi } from "vitest";
import { auditNfseXml, auditXml, getNoticeKind, sumItemTaxDifferences } from "../../src/index.js";
import type { AuditFinding, AuditNotice, AuditResult } from "../../src/index.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "../../src/rules/actions.js";
import { NFSE_FINDING_ACTIONS, NFSE_NOTICE_ACTIONS } from "../../src/rules/nfse/actions.js";
import { getRuleEntryId } from "../../src/rules/registry/create.js";
import { NFE_FINDINGS } from "../../src/rules/registry/nfe-findings.js";
import { NFE_NOTICES } from "../../src/rules/registry/nfe-notices.js";
import { NFSE_FINDINGS } from "../../src/rules/registry/nfse-findings.js";
import { NFSE_NOTICES } from "../../src/rules/registry/nfse-notices.js";
import type { FindingEntry, NoticeEntry, Span } from "../../src/rules/registry/types.js";
import { getPeriod } from "../../src/rules/registry/windows.js";
import type { EntryPeriodId } from "../../src/rules/registry/windows.js";
import { NFE_FINDING_SCENARIOS } from "./nfe-finding-scenarios.js";
import { NFE_NOTICE_SCENARIOS } from "./nfe-notice-scenarios.js";
import { NFSE_FINDING_SCENARIOS, NFSE_NOTICE_SCENARIOS } from "./nfse-scenarios.js";
import type { Scenario } from "./scenario-parts.js";

/** Vigência simulada: na tabela atual, nenhum CST a tem, e só três cClassTrib. */
const simulated = vi.hoisted(() => ({ expired: null as "cst" | "cClassTrib" | null }));
vi.mock("@audita-reforma/dados", async (importOriginal) => {
  const dados = await importOriginal<typeof import("@audita-reforma/dados")>();
  const expire = <Entry extends object>(entry: Entry | undefined, isExpired: boolean) =>
    entry && isExpired ? { ...entry, validity: { start: "2020-01-01", end: "2020-01-01" } } : entry;
  return {
    ...dados,
    findCst: (code: string) => expire(dados.findCst(code), simulated.expired === "cst"),
    findClassTrib: (code: string) =>
      expire(dados.findClassTrib(code), simulated.expired === "cClassTrib"),
  };
});

type Entry = FindingEntry<EntryPeriodId> | NoticeEntry<EntryPeriodId>;
type Occurrence = AuditFinding | AuditNotice;
interface DocumentRules {
  readonly entries: Readonly<Record<string, Entry>>;
  readonly findings: Readonly<Record<string, Entry>>;
  readonly scenarios: Readonly<Record<string, Scenario>>;
  readonly audit: (xml: string) => AuditResult;
}

const NFE: DocumentRules = {
  entries: { ...NFE_FINDINGS, ...NFE_NOTICES },
  findings: NFE_FINDINGS,
  scenarios: { ...NFE_FINDING_SCENARIOS, ...NFE_NOTICE_SCENARIOS },
  audit: auditXml,
};
const NFSE: DocumentRules = {
  entries: { ...NFSE_FINDINGS, ...NFSE_NOTICES },
  findings: NFSE_FINDINGS,
  scenarios: { ...NFSE_FINDING_SCENARIOS, ...NFSE_NOTICE_SCENARIOS },
  audit: auditNfseXml,
};

/** "O que fazer" de cada documento: texto fixo ou função dos dados da nota. */
const ACTIONS: Readonly<
  Record<Entry["document"], Record<"finding" | "notice", Readonly<Record<string, unknown>>>>
> = {
  "NF-e": { finding: FINDING_ACTIONS, notice: NOTICE_ACTIONS },
  "NFS-e": { finding: NFSE_FINDING_ACTIONS, notice: NFSE_NOTICE_ACTIONS },
};

const DAY_MS = 86_400_000;
const shiftDay = (date: string, days: number): string =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
const ANY_DATES = ["2024-12-31", "2025-06-15", "2026-06-15", "2027-01-15", "2029-06-15"];

/** Datas em que a condição deve aparecer e em que não deve: cada limite, na véspera e no dia. */
function listDates(span: Span<EntryPeriodId>, needsDate: boolean) {
  if (span === "always") {
    return { inside: [...ANY_DATES, ...(needsDate ? [] : [null])], outside: [] };
  }
  const periods = span.flatMap((name) => (name === "withoutDate" ? [] : [getPeriod(name)]));
  const edges = periods.flatMap(({ start, end }) => [
    ...(start === null ? [] : [shiftDay(start, -1), start]),
    ...(end === null ? [] : [end, shiftDay(end, 1)]),
  ]);
  const isInside = (date: string) =>
    periods.some(
      ({ start, end }) => (start === null || date >= start) && (end === null || date <= end),
    );
  const dates: (string | null)[] = [...new Set([...edges, ...ANY_DATES])];
  const inside = dates.filter((date) => date !== null && isInside(date));
  const outside = dates.filter((date) => date !== null && !isInside(date));
  (span.includes("withoutDate") ? inside : outside).push(null);
  return { inside, outside };
}

/** Erro que ainda não valia na data da nota, ou nota sem data: sai como aviso (decisão G4). */
function isEarly(entry: Entry, date: string | null): boolean {
  if (!("errorSince" in entry) || entry.errorSince === undefined) {
    return false;
  }
  const { start } = getPeriod(entry.errorSince);
  return date === null || (start !== null && date < start);
}

const EXPIRED_CODES: Readonly<Record<string, "cst" | "cClassTrib">> = {
  "CR002.expired": "cst",
  "CR003.expired": "cClassTrib",
  "CR102.expired": "cst",
  "CR103.expired": "cClassTrib",
};

function findOccurrences(
  { audit, scenarios }: DocumentRules,
  id: string,
  date: string | null,
): readonly Occurrence[] {
  simulated.expired = EXPIRED_CODES[id] ?? null;
  const { findings, notices } = audit(scenarios[id]!(date));
  return [...findings, ...notices].filter((occurrence) => getRuleEntryId(occurrence) === id);
}

/**
 * Achados em que a rejeição registrada pode não sair: o valor só a traz se também falhar na conta da NT,
 * e a E0855 só existe no leiaute 1.02.
 */
const CONDITIONAL_REJECTION = /^CR00[45]\.\w+\.value$|^CR101\.missingIbsCbs$/;

/** Rejeições que o texto cita: número da SEFAZ ou regra do Anexo I da NFS-e. */
const REJECTION = /\brejeiç(?:ão|ões) (\d{3,4})\b|\bregra (E\d{4})\b/g;
const listRejections = (text: string): readonly string[] =>
  [...text.matchAll(REJECTION)].map(([, sefaz, annex]) => sefaz ?? annex ?? "");

describe.each([NFE, NFSE])("registro: cenários", (document) => {
  describe.each(Object.entries(document.entries))("%s", (id, entry) => {
    const { decidedBy, applied } = entry.validity;
    const { inside, outside } = listDates(
      applied,
      entry.requiredContext.includes(decidedBy === "dCompet" ? "dCompet" : "dhEmi"),
    );

    it("aparece nas datas aplicadas, e só nelas", () => {
      const appears = (date: string | null) => findOccurrences(document, id, date).length > 0;
      expect(inside.filter((date) => !appears(date))).toEqual([]);
      expect(outside.filter(appears)).toEqual([]);
    });

    it("traz os campos, a ação, as rejeições e o impacto registrados", () => {
      const rejections = entry.sources.flatMap((source) =>
        "rejection" in source ? [source.rejection] : [],
      );
      for (const date of inside) {
        for (const occurrence of findOccurrences(document, id, date)) {
          const isFinding = "field" in occurrence;
          expect(entry.fields).toContain(isFinding ? occurrence.field : occurrence.group);
          // O achado tem gravidade e impacto; o aviso NOT_CHECKED, não.
          expect(id in document.findings).toBe(isFinding);
          if (isFinding) {
            expect(occurrence.severity).toBe(isEarly(entry, date) ? "warning" : entry.outcome);
            const { rejection, message } = occurrence;
            expect(message).not.toMatch(/[Ss]eria rejeitada|prevê rejeição/);
            if (rejection !== undefined) {
              expect(rejections).toContain(rejection.code);
            } else if (!CONDITIONAL_REJECTION.test(id)) {
              expect(rejections).toEqual([]);
            }
          } else {
            expect(getNoticeKind(occurrence)).toBe(entry.outcome);
          }
          const action = ACTIONS[entry.document][isFinding ? "finding" : "notice"][entry.action];
          if (typeof action === "string") {
            expect(occurrence.action).toBe(action);
          } else {
            expect(action).toBeTypeOf("function");
          }
          for (const rejection of listRejections(occurrence.message)) {
            expect(rejections).toContain(rejection);
          }
          if (isFinding) {
            const { ibsDifferenceCents, cbsDifferenceCents } = sumItemTaxDifferences([occurrence]);
            const isSummed = ibsDifferenceCents !== 0n || cbsDifferenceCents !== 0n;
            expect(isSummed ? "summed" : "notSummed").toBe(
              isEarly(entry, date) ? "notSummed" : entry.impact,
            );
          }
        }
      }
    });
  });
});
