import { describe, expect, it } from "vitest";
import { SOURCES } from "../../src/rules/registry/sources.js";
import { NT_RULES, ntRule } from "../../src/rules/registry/nt-rules.js";
import type { NtRuleId } from "../../src/rules/registry/nt-rules.js";
import { PERIODS, isInPeriod } from "../../src/rules/registry/periods.js";
import type { PeriodId } from "../../src/rules/registry/periods.js";
import type { RegisteredPeriod } from "../../src/rules/registry/types.js";

const DAY_MS = 86_400_000;
const shiftDay = (date: string, days: number): string =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

const periods: ReadonlyArray<readonly [string, RegisteredPeriod]> = Object.entries(PERIODS);

describe("registro: vigências", () => {
  it.each(periods)("%s tem fonte e vale do primeiro ao último dia", (name, period) => {
    const id = name as PeriodId;
    expect(period.basis.length).toBeGreaterThan(0);
    for (const { source, item } of period.basis) {
      expect(SOURCES).toHaveProperty(source);
      expect(item).toMatch(/\S/);
    }
    expect(period.start ?? period.end).not.toBeNull();
    if (period.start !== null) {
      expect(isInPeriod(id, period.start)).toBe(true);
      expect(isInPeriod(id, shiftDay(period.start, -1))).toBe(false);
    }
    if (period.end !== null) {
      expect(isInPeriod(id, period.end)).toBe(true);
      expect(isInPeriod(id, shiftDay(period.end, 1))).toBe(false);
    }
  });

  it("nota sem data não está em nenhum período", () => {
    expect(periods.filter(([id]) => isInPeriod(id as PeriodId, null))).toEqual([]);
  });

  it("o adiamento é uma camada: as datas da lei e do ato continuam registradas", () => {
    expect(PERIODS.importObligation.start).toBe(PERIODS.postponement.start);
    expect(PERIODS.monophasicObligation.start).toBe(PERIODS.postponement.start);
    expect(PERIODS.rates2027.start).toBe(shiftDay(PERIODS.postponement.end, 1));
  });
});

describe("registro: regras da NT", () => {
  const ids = Object.keys(NT_RULES) as NtRuleId[];

  it("cada rejeição pertence a uma regra, salvo a 1037, da CBS antes e depois de 2027", () => {
    const rejections = ids.map((id) => NT_RULES[id].rejection);
    const repeated = rejections.filter((code, index) => rejections.indexOf(code) !== index);
    expect(repeated).toEqual(["1037"]);
  });

  it("só três regras estão sem data de produção", () => {
    const pending = ids.filter((id) => typeof NT_RULES[id].production !== "string");
    expect(pending).toEqual(["UB12-05", "UB12-10", "UB13-40"]);
  });

  it("a NT 2026.005 é citada pelo nome; a NT 2025.002 é o padrão", () => {
    expect(ntRule("UB35-10")).toEqual({ rejection: "1041", rule: "UB35-10" });
    expect(ntRule("W59h-10")).toEqual({
      rejection: "1275",
      rule: "W59h-10",
      note: "NT 2026.005 v1.01",
    });
  });
});
