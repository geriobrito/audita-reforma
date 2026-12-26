import { describe, expect, it } from "vitest";
import { buildCr002LegalBasis } from "../../src/rules/legal-basis.js";
import { createFinding } from "../../src/rules/registry/create.js";
import type { FindingId } from "../../src/rules/registry/create.js";
import { NFE_FINDINGS } from "../../src/rules/registry/nfe-findings.js";
import { NFSE_FINDINGS } from "../../src/rules/registry/nfse-findings.js";

const ENTRIES = Object.entries({ ...NFE_FINDINGS, ...NFSE_FINDINGS });

/** Achado sem conteúdo: a gravidade depende só do id. */
const DETAIL = {
  itemNumber: null,
  field: "",
  message: "",
  expected: null,
  found: null,
  legalBasis: buildCr002LegalBasis(),
  action: "",
} as const;

describe("gravidade dos achados", () => {
  it.each(ENTRIES)("%s: a do relatório é a do registro", (id, { outcome }) => {
    expect(createFinding(id as FindingId, DETAIL).severity).toBe(outcome);
  });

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
