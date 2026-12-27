import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SIMULATION_NOTICE, createEmptyForm } from "../src/calculator-form";
import type { CalculatorForm } from "../src/calculator-form";
import { CalculatorPage } from "../src/components/CalculatorPage";

const FORM: CalculatorForm = {
  date: "2026-12-15",
  regime: "regular",
  classTribCode: "200032",
  operation: "1.000,00",
  excluded: "",
};

const render = (change: Partial<CalculatorForm> = {}): string =>
  renderToStaticMarkup(
    createElement(CalculatorPage, { form: { ...FORM, ...change }, onChange: () => undefined }),
  );

const listValues = (html: string): readonly string[] =>
  [...html.matchAll(/calc-tax__value">([^<]+)</g)].map((match) => match[1] ?? "");

describe("calculadora do site — página", () => {
  it("mostra o aviso fixo e o link para conferir o XML em toda resposta", () => {
    for (const html of [
      renderToStaticMarkup(
        createElement(CalculatorPage, { form: createEmptyForm(), onChange: () => undefined }),
      ),
      render(),
      render({ date: "2027-01-15" }),
      render({ classTribCode: "410999" }),
      render({ regime: "mei" }),
    ]) {
      expect(html).toContain(SIMULATION_NOTICE);
      expect(html).toContain('Já emitiu a nota? <a href="#conferir">Confira o XML</a>');
    }
  });

  it("mostra base, alíquota, redução, alíquota efetiva e valor de cada tributo", () => {
    const html = render();
    expect(html).toContain("<strong>R$ 1.000,00</strong>");
    expect(listValues(html)).toEqual(["R$ 3,60", "R$ 0,40", "R$ 0,00"]);
    const [cbs = ""] = html.split('<li class="calc-tax">').slice(1);
    for (const [name, value] of [
      ["Alíquota", "0,9%"],
      ["Redução", "60%"],
      ["Alíquota efetiva", "0,36%"],
    ]) {
      expect(cbs).toContain(`<dt>${name}</dt><dd>${value}</dd>`);
    }
    expect(html).toContain("Copiar resultado");
  });

  it("as fontes têm link oficial que abre em nova aba", () => {
    const sources = render().split('class="calc-sources"')[1] ?? "";
    expect(sources).toMatch(
      /<a href="https:\/\/www\.planalto\.gov\.br[^"]+" target="_blank" rel="noopener noreferrer">LC 214\/2025, art\. 12/,
    );
    expect(sources).toContain("https://www.nfe.fazenda.gov.br/");
  });

  it("em janeiro e fevereiro de 2027, o aviso do STF vem antes do valor", () => {
    const html = render({ date: "2027-02-28" });
    expect(html).toContain(">Estimativa<");
    expect(html.indexOf("discussão no STF")).toBeLessThan(html.indexOf("calc-tax__value"));
    expect(html.indexOf("discussão no STF")).toBeGreaterThan(-1);
    expect(render({ date: "2027-03-01" })).not.toContain(">Estimativa<");
  });

  it.each([
    [{ regime: "simples", date: "2027-03-15" }, "PGDAS-D"],
    [{ classTribCode: "410999" }, "Sem IBS e CBS a calcular"],
    [{ classTribCode: "000005" }, "As fontes se contradizem"],
    [{ date: "2028-01-01" }, "Ainda não há alíquota da CBS para 2028"],
    [{ operation: "" }, "Preencha o valor da operação"],
  ] as const)("%j não mostra valor e diz o motivo", (change, reason) => {
    const html = render(change);
    expect(html).toContain(reason);
    expect(listValues(html)).toEqual([]);
  });

  it("todo campo tem rótulo, e o navegador não guarda o que foi digitado", () => {
    const html = render();
    const controls = [...html.matchAll(/<(?:input|select)[^>]*>/g)].map((match) => match[0]);
    expect(controls).toHaveLength(5);
    for (const control of controls) {
      const id = /id="([^"]+)"/.exec(control)?.[1] ?? "";
      expect(html).toContain(`for="${id}"`);
      expect(control.toLowerCase()).toContain('autocomplete="off"');
      expect(control).not.toMatch(/ name=/);
    }
    expect(html).not.toContain("<form");
  });
});
