import { describe, expect, it } from "vitest";
import { findStatutoryRate } from "../src/rules/legal-rates.js";

const TEST_UF = { rateScale4: 1_000, article: "art. 343" };
const TEST_MUN = { rateScale4: 0, article: "art. 343" };
const TEST_CBS = { rateScale4: 9_000, article: "art. 346" };
/** Resolução do Senado Federal nº 61/2026 (10,5%) menos 0,1 ponto percentual do art. 347. */
const CBS_2027 = {
  rateScale4: 104_000,
  article: "art. 347",
  act: "Resolução do Senado Federal nº 61, de 2026",
};
const TRANSITION = { rateScale4: 500, article: "art. 344" };

describe("alíquotas fixadas em lei, por intervalo de datas", () => {
  it.each([
    ["2024-12-31", null, null, null],
    ["2025-01-01", TEST_UF, TEST_MUN, TEST_CBS],
    ["2026-12-31", TEST_UF, TEST_MUN, TEST_CBS],
    // Bimestre adiado pelo acordo nas ADIs 8.053 e 8.071: nenhum número a afirmar.
    ["2027-01-01", null, null, null],
    ["2027-02-28", null, null, null],
    ["2027-03-01", TRANSITION, TRANSITION, CBS_2027],
    ["2027-12-31", TRANSITION, TRANSITION, CBS_2027],
    // A resolução só alcança o exercício de 2027.
    ["2028-01-01", TRANSITION, TRANSITION, null],
    ["2028-12-31", TRANSITION, TRANSITION, null],
    ["2029-01-01", null, null, null],
  ])("%s", (issuedAt, ibsUf, ibsMun, cbs) => {
    for (const [name, expected] of [
      ["gIBSUF", ibsUf],
      ["gIBSMun", ibsMun],
      ["gCBS", cbs],
    ] as const) {
      const rate = findStatutoryRate(name, issuedAt);
      if (expected === null) {
        expect(rate, name).toBeNull();
      } else {
        expect(rate, name).toMatchObject(expected);
      }
    }
  });
});
