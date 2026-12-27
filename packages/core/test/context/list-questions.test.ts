import { describe, expect, it } from "vitest";
import { CONTEXT_QUESTIONS, getAnswerLabel, listContextQuestions } from "../../src/index.js";
import type { ContextAnswerOption } from "../../src/context/questions.js";
import { buildNfe } from "../nfe-builder.js";
import { buildNfse } from "../nfse-builder.js";
import { auditWithAnswers } from "../support/context.js";

const listFor = (xml: string) =>
  listContextQuestions(auditWithAnswers(xml)).map(
    ({ question, isHighlighted }) => `${question}${isHighlighted ? " em destaque" : ""}`,
  );
const nfeWith = (emit: string) => buildNfe({ cst: "000", cClassTrib: "000001", emit });

describe("perguntas que cabem em cada nota", () => {
  it("o regime é sempre oferecido, e em destaque só quando a nota não o declara", () => {
    expect(listFor(nfeWith("<CRT>3</CRT>"))).toEqual(["issuerRegime"]);
    expect(listFor(nfeWith(""))).toEqual(["issuerRegime em destaque"]);
    expect(listFor(nfeWith("<CRT>9</CRT>"))).toEqual(["issuerRegime em destaque"]);
    expect(listFor(buildNfse())).toEqual(["issuerRegime"]);
    expect(listFor(buildNfse({ simplesOption: null }))).toEqual(["issuerRegime em destaque"]);
    expect(listFor(buildNfse({ simplesOption: null, statusCode: "107" }))).toEqual([
      "issuerRegime",
    ]);
  });

  it("a do PIS e da Cofins vem com a da operação, na mesma nota", () => {
    const xml = buildNfse({ declared: false, serviceCode: "150101", pisCofins: null });
    expect(listFor(xml)).toContain("pisCofins em destaque");
    expect(
      listFor(buildNfse({ declared: false, calculated: false, serviceCode: "150101" })),
    ).toEqual(["issuerRegime", "specificRegime em destaque"]);
  });
});

describe("texto das perguntas", () => {
  it("concorda com a quantidade de notas", () => {
    expect(CONTEXT_QUESTIONS.issuerRegime.ask()).toBe(
      "Qual era o regime deste emitente no período?",
    );
    expect(CONTEXT_QUESTIONS.digitalPlatform.ask(1)).toBe(
      "Nesta nota, houve plataforma digital na operação?",
    );
    expect(CONTEXT_QUESTIONS.pisCofins.ask(12)).toBe(
      "Nestas 12 notas, o que vale para o PIS e a Cofins da operação?",
    );
    expect(CONTEXT_QUESTIONS.specificRegime.ask(3)).toBe(
      "Nestas 3 notas, o serviço é de regime específico registrado na DeRE?",
    );
  });

  it("toda pergunta termina com Não sei, e nada fala em verificado ou comprovado", () => {
    for (const { ask, help, answers } of Object.values(CONTEXT_QUESTIONS)) {
      const options: readonly ContextAnswerOption[] = answers;
      expect(options.at(-1)).toEqual({ id: "unknown", label: "Não sei" });
      const texts = [ask(2), help, ...options.flatMap(({ label, help: tip }) => [label, tip])];
      expect(texts.join(" ")).not.toMatch(/verificad|comprovad/i);
    }
    expect(getAnswerLabel("issuerRegime", "mei")).toBe("MEI");
  });
});
