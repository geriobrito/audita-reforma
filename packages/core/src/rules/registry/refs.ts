import { NT_RULES } from "./nt-rules.js";
import type { NtRuleId } from "./nt-rules.js";
import type { SourceId } from "./sources.js";
import type { DecidingDate, SourceGap, SourceRef, Span } from "./types.js";
import type { EntryPeriodId } from "./windows.js";

/** Atalhos para escrever as entradas do registro. */

export const REGIMES = {
  all: ["regular", "simples", "mei"],
  regular: ["regular"],
  simples: ["simples"],
  mei: ["mei"],
  taxed: ["regular", "simples"],
} as const;

/** Trecho de uma fonte. */
export const from = (source: SourceId, item: string): SourceRef => ({ source, item });

/** Dever geral, que sozinho não sustenta erro no campo. */
export const general = (source: SourceId, item: string): SourceRef => ({
  source,
  item,
  isGeneral: true,
});

/** Regra de validação da nota técnica, com a rejeição. */
export const nt = (rule: NtRuleId, detail = ""): SourceRef => ({
  source: NT_RULES[rule].source,
  item: `regra ${rule}${detail === "" ? "" : `, ${detail}`}`,
  rejection: NT_RULES[rule].rejection,
});

export const gap = (reason: string): SourceGap => ({ gap: reason });

/** Vigência em que a data da fonte e a aplicada são a mesma. */
export const agreed = (span: Span<EntryPeriodId>, decidedBy: DecidingDate = "dhEmi") => ({
  decidedBy,
  official: span,
  applied: span,
});
