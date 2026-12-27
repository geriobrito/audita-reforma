import { describe, expect, it } from "vitest";
import {
  SIMULATION_NOTICE,
  buildCopyText,
  createEmptyForm,
  describePending,
  evaluateForm,
  formatPercent,
  parseBrlToCents,
  searchClassTribs,
} from "../src/calculator-form";
import type { CalculatorForm } from "../src/calculator-form";

const FORM: CalculatorForm = {
  date: "2026-12-15",
  regime: "regular",
  classTribCode: "000001",
  operation: "1.000,00",
  excluded: "142,50",
};

function copy(change: Partial<CalculatorForm> = {}): string {
  const form = { ...FORM, ...change };
  const evaluation = evaluateForm(form);
  if (evaluation.result === null) {
    throw new Error("Sem resultado para copiar.");
  }
  return buildCopyText(form, { ...evaluation, result: evaluation.result });
}

describe("calculadora do site — campos", () => {
  it.each([
    ["0", 0],
    ["1000", 100_000],
    ["1000,5", 100_050],
    ["1.234,56", 123_456],
    [" R$ 1.234.567,89 ", 123_456_789],
    ["9.999.999.999.999,99", 999_999_999_999_999],
  ])("lê %j em centavos inteiros", (text, cents) => {
    expect(parseBrlToCents(text)).toBe(cents);
  });

  // "1000.50" e "1,234.56" podem ser outra coisa: não se adivinha.
  it.each(["", "abc", "-1", "1000.50", "1.23", "1,234.56", "1,234", "1e5", "10.000.000.000.000,00"])(
    "recusa %j",
    (text) => {
      expect(parseBrlToCents(text)).toBeNull();
    },
  );

  it("começa no dia de hoje, sem código escolhido", () => {
    expect(createEmptyForm(new Date(2027, 0, 5, 23, 59))).toEqual({
      date: "2027-01-05",
      regime: "regular",
      classTribCode: "",
      operation: "",
      excluded: "",
    });
  });

  it("diz o que falta preencher, sem tratar campo vazio como erro", () => {
    const empty = { ...FORM, date: "", classTribCode: "", operation: "", excluded: "" };
    const evaluation = evaluateForm(empty);
    expect(evaluation).toMatchObject({ errors: {}, result: null });
    expect(describePending(empty, evaluation)).toBe(
      "Preencha a data da operação, o cClassTrib e o valor da operação para ver o resultado.",
    );
    const noValue = { ...FORM, operation: "" };
    expect(describePending(noValue, evaluateForm(noValue))).toBe(
      "Preencha o valor da operação para ver o resultado.",
    );
  });

  it("aponta o campo errado e não mostra resultado", () => {
    const wrongValue = { ...FORM, operation: "1000.50" };
    expect(evaluateForm(wrongValue)).toMatchObject({
      errors: { operation: expect.stringContaining("vírgula") },
      result: null,
    });
    expect(describePending(wrongValue, evaluateForm(wrongValue))).toContain("Corrija o campo");
    expect(evaluateForm({ ...FORM, excluded: "x" }).errors.excluded).toContain("vírgula");
    expect(evaluateForm({ ...FORM, excluded: "1.000,01" })).toMatchObject({
      errors: { excluded: expect.stringContaining("maiores") },
      result: null,
    });
  });

  it("no Simples e no MEI, responde sem código nem valor", () => {
    for (const regime of ["simples", "mei"] as const) {
      const { result } = evaluateForm({ ...createEmptyForm(new Date(2027, 2, 1)), regime });
      expect(result).toMatchObject({ status: "notCalculated", cause: "regime" });
    }
  });
});

describe("calculadora do site — busca de cClassTrib", () => {
  const codes = (query: string) => searchClassTribs(query).map(({ code }) => code);

  it("sem busca, lista a tabela inteira", () => {
    expect(codes("")).toHaveLength(182);
    expect(codes("  ")).toHaveLength(182);
  });

  it("busca por código e por palavras, sem diferenciar acento nem maiúscula", () => {
    expect(codes("200047")).toEqual(["200047"]);
    expect(codes("BARES restaurantes")).toEqual(["200047"]);
    expect(codes("educacao desportiva")).toContain("200041");
    expect(codes("educação DESPORTIVA")).toEqual(codes("educacao desportiva"));
    expect(codes("nada parecido")).toEqual([]);
  });
});

describe("calculadora do site — textos", () => {
  it("mostra o percentual sem zeros à direita", () => {
    expect([0, 500, 1_000, 9_000, 41_600, 104_000, 600_000, 1_000_000].map(formatPercent)).toEqual([
      "0%", "0,05%", "0,1%", "0,9%", "4,16%", "10,4%", "60%", "100%",
    ]);
  });

  it("o texto copiado traz o aviso, os dados, os valores e as fontes", () => {
    const text = copy();
    expect(text.split("\n")[1]).toBe(SIMULATION_NOTICE);
    for (const line of [
      "Data da operação: 15/12/2026",
      "CST: 000 (Tributação integral)",
      "Valor da operação: R$ 1.000,00",
      "Valores fora da base: R$ 142,50",
      "Base de cálculo: R$ 857,50",
      "CBS: R$ 7,72 (alíquota 0,9%, redução 0%, alíquota efetiva 0,9%)",
      "IBS estadual: R$ 0,86 (alíquota 0,1%, redução 0%, alíquota efetiva 0,1%)",
      "IBS municipal: R$ 0,00 (alíquota 0%, redução 0%, alíquota efetiva 0%)",
      "IBS total: R$ 0,86",
      "- IT 2025.002 v1.80 (tabela de cClassTrib)",
    ]) {
      expect(text.split("\n")).toContain(line);
    }
    expect(text).not.toMatch(/undefined|NaN|null|<[a-z]/);
  });

  it("todo texto copiado tem o aviso de simulação, também sem valor", () => {
    expect(copy({ date: "2027-01-15" })).toMatch(/Resultado \(estimativa\)[\s\S]*STF/);
    const texts = [
      copy({ date: "2027-01-15" }),
      copy({ classTribCode: "410999" }),
      copy({ classTribCode: "000005" }),
      copy({ regime: "simples", date: "2027-03-15" }),
      copy({ date: "2028-01-01" }),
    ];
    for (const text of texts) {
      expect(text).toContain(SIMULATION_NOTICE);
      expect(text).toContain("\nFontes\n- ");
    }
    // Sem conta, os valores digitados não entram no texto.
    for (const text of texts.slice(1)) {
      expect(text).not.toContain("1.000,00");
    }
    // No Simples, a resposta não depende do código que ficou escolhido.
    expect(texts[3]).not.toContain("cClassTrib: 000001");
  });
});
