import { describe, expect, it } from "vitest";
import { CONTEXT_QUESTIONS, getNoticeKind, listContextQuestions } from "../../src/index.js";
import type { AuditResult } from "../../src/index.js";
import { getRuleEntryId } from "../../src/rules/registry/create.js";
import { NFE_NOTICES } from "../../src/rules/registry/nfe-notices.js";
import { NFSE_NOTICES } from "../../src/rules/registry/nfse-notices.js";
import { QUESTIONS } from "../../src/rules/registry/questions.js";
import { SOURCES } from "../../src/rules/registry/sources.js";
import type { SourceRef, Span } from "../../src/rules/registry/types.js";
import { getPeriod } from "../../src/rules/registry/windows.js";
import type { EntryPeriodId } from "../../src/rules/registry/windows.js";
import { ANSWERS, auditWithAnswers, prepareAudit, withoutConfirmations } from "../support/context.js";
import { NFE_FINDING_SCENARIOS } from "./nfe-finding-scenarios.js";
import { NFE_NOTICE_SCENARIOS } from "./nfe-notice-scenarios.js";
import { NFSE_FINDING_SCENARIOS, NFSE_NOTICE_SCENARIOS } from "./nfse-scenarios.js";
import { nfeWithoutGroup } from "./scenario-parts.js";
import type { Scenario } from "./scenario-parts.js";

interface Entry {
  readonly sources: readonly SourceRef[];
  readonly conflicts: readonly string[];
  readonly answers: Readonly<Record<string, Readonly<Record<string, Span<EntryPeriodId>>>>>;
}
const REGISTRY: Readonly<Record<string, Entry>> = QUESTIONS;
const NOTICES = { ...NFE_NOTICES, ...NFSE_NOTICES };

/** Véspera e dia de cada data que decide uma resposta, e nota sem data. */
const DATES = [
  "2025-12-31",
  "2026-01-01",
  "2026-08-02",
  "2026-08-03",
  "2026-09-30",
  "2026-10-01",
  "2026-12-13",
  "2026-12-14",
  "2026-12-31",
  "2027-01-01",
  "2027-02-28",
  "2027-03-01",
  null,
] as const;

/** Toda condição do registro, e a falta do CRT, que o cenário de unusableTags não isola. */
const SCENARIOS: Readonly<Record<string, Scenario>> = {
  ...NFE_FINDING_SCENARIOS,
  ...NFE_NOTICE_SCENARIOS,
  ...NFSE_FINDING_SCENARIOS,
  ...NFSE_NOTICE_SCENARIOS,
  "CR001.unusableTags, só o CRT": nfeWithoutGroup({ emit: "<xNome>EMITENTE SINTETICO</xNome>" }),
};

const isInSpan = (span: Span<EntryPeriodId> | undefined, date: string | null): boolean =>
  span === "always" ||
  (span ?? []).some((name) => {
    if (name === "withoutDate" || date === null) {
      return name === "withoutDate" && date === null;
    }
    const { start, end } = getPeriod(name);
    return (start === null || date >= start) && (end === null || date <= end);
  });

const listIds = ({ notices }: AuditResult) => notices.map((notice) => String(getRuleEntryId(notice)));

describe("registro: perguntas do contexto confirmado", () => {
  it("traz as mesmas perguntas e respostas da tela, com fonte", () => {
    expect(Object.keys(REGISTRY)).toEqual(Object.keys(CONTEXT_QUESTIONS));
    for (const [id, { answers }] of Object.entries(CONTEXT_QUESTIONS)) {
      expect([...Object.keys(REGISTRY[id]!.answers), "unknown"]).toEqual(
        answers.map((answer) => answer.id),
      );
      expect(REGISTRY[id]!.sources.every(({ source }) => source in SOURCES)).toBe(true);
    }
  });

  it("a Q4, sobre pessoa física, ficou de fora (decisão E1)", () => {
    expect(Object.keys(CONTEXT_QUESTIONS)).toEqual([
      "issuerRegime",
      "specificRegime",
      "digitalPlatform",
      "pisCofins",
    ]);
  });

  it("todo conflito é aviso, sem somar no impacto", () => {
    const conflicts = Object.values(REGISTRY).flatMap((entry) => entry.conflicts);
    expect(conflicts).toEqual([
      "NFE.regimeConflict",
      "NFSE.regimeConflict",
      "NFSE.pisCofinsConflict",
    ]);
    for (const id of conflicts) {
      expect(NOTICES[id as keyof typeof NOTICES]).toMatchObject({
        outcome: "warning",
        impact: "notSummed",
      });
    }
  });

  it("todo aviso que uma resposta resolve é de não conferido e abre a pergunta", () => {
    for (const [question, { answers }] of Object.entries(REGISTRY)) {
      for (const id of Object.values(answers).flatMap((resolved) => Object.keys(resolved))) {
        expect(NOTICES[id as keyof typeof NOTICES].outcome).toBe("unchecked");
        const date = "2026-12-15";
        const scenario = id === "CR001.unusableTags" ? `${id}, só o CRT` : id;
        const open = listContextQuestions(auditWithAnswers(SCENARIOS[scenario]!(date)));
        expect(open, id).toContainEqual({ question, isHighlighted: true });
      }
    }
  });
});

describe("matriz: cada resposta contra cada condição do registro", () => {
  const resolved = new Set<string>();

  it.each(Object.entries(SCENARIOS))("%s", (_name, scenario) => {
    for (const date of DATES) {
      const audit = prepareAudit(scenario(date));
      const base = audit();
      const errors = base.findings.filter(({ severity }) => severity === "error");
      expect(base).not.toHaveProperty("confirmations");

      for (const [question, answer, answers] of ANSWERS) {
        const label = `${question} ${answer} em ${date}`;
        const result = audit(answers);
        const effect = result.confirmations?.[0]?.effect;
        expect(result.confirmations, label).toMatchObject([{ question, answer }]);

        // Trava: todo erro continua, com o mesmo texto e o mesmo valor.
        for (const error of errors) {
          expect(result.findings, label).toContainEqual(error);
        }
        // Só some o "não conferido" que o registro liga à resposta, e só nas datas dela.
        const after = listIds(result);
        const gone = listIds(base).filter((id) => !after.includes(id));
        for (const id of gone) {
          expect(isInSpan(REGISTRY[question]!.answers[answer]![id], date), `${label}: ${id}`).toBe(
            true,
          );
          resolved.add(`${question} ${answer} ${id}`);
        }

        const conflicts = result.notices.filter((notice) =>
          REGISTRY[question]!.conflicts.includes(String(getRuleEntryId(notice))),
        );
        expect(conflicts.length > 0, label).toBe(effect === "conflict");
        if (effect === "conflict") {
          // O conflito só acrescenta um aviso: nada mais muda, nem o impacto.
          expect(conflicts.map(getNoticeKind)).toEqual(["warning"]);
          expect(result.findings, label).toEqual(base.findings);
          expect(
            result.notices.filter((notice) => !conflicts.includes(notice)),
            label,
          ).toEqual(base.notices);
        }
        if (effect === "no_effect") {
          expect(withoutConfirmations(result), label).toEqual(base);
        }
        // Achado novo sempre diz de qual confirmação dependeu.
        for (const finding of result.findings) {
          const isNew = !base.findings.some(({ message }) => message === finding.message);
          expect(finding.confirmedBy, label).toEqual(isNew ? [question] : undefined);
          if (isNew) {
            expect(finding.message).toContain("Conferido com base na sua confirmação: ");
          }
        }
      }
    }
  });

  it("todo par registrado resolve a dúvida em algum cenário", () => {
    const registered = Object.entries(REGISTRY).flatMap(([question, { answers }]) =>
      Object.entries(answers).flatMap(([answer, notices]) =>
        Object.keys(notices).map((id) => `${question} ${answer} ${id}`),
      ),
    );
    expect([...resolved].sort()).toEqual([...registered].sort());
  });
});
