import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTEXT_QUESTIONS, formatReportAsCsv, formatReportAsJson } from "@audita-reforma/core";
import type { ContextConfirmation, QuestionId } from "@audita-reforma/core";
import { ContextPanel } from "../src/components/ContextPanel";
import { InvoiceDetailPanel } from "../src/components/InvoiceDetailPanel";
import { InvoiceTable } from "../src/components/InvoiceTable";
import {
  applyConfirmations,
  countChangedNotes,
  createContextBatch,
} from "../src/context-batch";
import type { ContextBatch } from "../src/context-batch";
import { createConfirmation, listIssuerQuestions } from "../src/context-questions";
import type { GivenAnswer, PendingQuestion } from "../src/context-questions";
import { auditWebFiles } from "../src/web-batch";
import type { AuditedNote, WebInputFile } from "../src/web-batch";

const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");
const readFixture = (name: string) => fs.readFileSync(path.join(FIXTURES_DIR, `${name}.xml`), "utf8");

const INTERMEDIARY = "nfse-sem-destaque-com-intermediario";
const BANKING = "nfse-sem-destaque-servico-bancario";
const NO_PIS_COFINS = "nfse-sem-pis-cofins";
const WITHHELD = "nfse-pis-cofins-retidos";

/** Arquivo em memória que conta quantas vezes foi lido. */
function createFile(name: string, content: string) {
  const state = { content, reads: 0 };
  const file: WebInputFile = {
    name: `${name}.xml`,
    size: content.length,
    text: () => {
      state.reads += 1;
      return Promise.resolve(state.content);
    },
  };
  return { file, state };
}

type Source = string | readonly [name: string, content: string];

async function openBatch(sources: readonly Source[], maxOccurrences?: number) {
  const opened = sources.map((source) =>
    typeof source === "string"
      ? createFile(source, readFixture(source))
      : createFile(source[0], source[1]),
  );
  const notes: AuditedNote[] = [];
  const report = await auditWebFiles(
    opened.map(({ file }) => file),
    {
      yieldEvery: 0,
      onAudited: (note) => notes.push(note),
      ...(maxOccurrences !== undefined ? { limits: { maxOccurrences } } : {}),
    },
  );
  const states = Object.fromEntries(opened.map(({ file, state }) => [file.name, state]));
  return { batch: createContextBatch(report, notes), states };
}

const listPending = (batch: ContextBatch, answers: readonly GivenAnswer[] = []) =>
  listIssuerQuestions(batch, answers).flatMap(({ highlighted }) => highlighted);

const describePending = ({ question, notes }: PendingQuestion) => [
  question,
  ...notes.map(({ file }) => file.replace(".xml", "")),
];

/** Responde a uma pergunta para todas as notas dela, ou só para as escolhidas. */
function answerPending(
  pending: PendingQuestion,
  answer: string,
  id: number,
  noteIds = pending.notes.map((note) => note.id),
): GivenAnswer {
  const confirmation = createConfirmation(pending, answer, noteIds, pending.period);
  return { id, issuerKey: pending.issuerKey, confirmation };
}

const apply = (batch: ContextBatch, answers: readonly GivenAnswer[]) =>
  applyConfirmations(
    batch,
    answers.map(({ confirmation }) => confirmation),
    { yieldEvery: 0 },
  );

/** Tudo o que o usuário vê ou exporta do lote. */
const renderAll = ({ report }: ContextBatch) =>
  [
    formatReportAsJson(report),
    formatReportAsCsv(report),
    renderToStaticMarkup(createElement(InvoiceTable, { report })),
    ...report.invoices.map((invoice) =>
      renderToStaticMarkup(
        createElement(InvoiceDetailPanel, { invoice, occurrenceLimit: report.occurrenceLimit }),
      ),
    ),
  ].join("\n");

const renderPanel = (batch: ContextBatch, answers: readonly GivenAnswer[] = [], isBusy = false) => {
  const noop = () => undefined;
  return renderToStaticMarkup(
    createElement(ContextPanel, {
      batch,
      answers,
      isBusy,
      status: "",
      onAnswer: noop,
      onUndo: noop,
      onUndoAll: noop,
    }),
  );
};

const findPending = (batch: ContextBatch, question: QuestionId, answers?: readonly GivenAnswer[]) =>
  listPending(batch, answers).find((pending) => pending.question === question)!;

describe("contexto confirmado no site — perguntas do lote", () => {
  it("agrupa por emitente, com as notas de cada pergunta", async () => {
    const other = readFixture(NO_PIS_COFINS).replaceAll("00000000000191", "00000000000272");
    const { batch } = await openBatch([
      INTERMEDIARY,
      BANKING,
      NO_PIS_COFINS,
      WITHHELD,
      ["outro-emitente", other],
    ]);
    const [first, second, ...rest] = listIssuerQuestions(batch, []);
    expect(rest).toEqual([]);
    expect([first?.key, second?.key]).toEqual(["00000000000191", "00000000000272"]);
    expect(first?.highlighted.map(describePending)).toEqual([
      ["digitalPlatform", INTERMEDIARY],
      ["specificRegime", BANKING],
      ["pisCofins", WITHHELD, NO_PIS_COFINS],
    ]);
    expect(second?.highlighted.map(describePending)).toEqual([["pisCofins", "outro-emitente"]]);
    // A nota declara o regime: a pergunta existe, mas é opcional.
    expect(first?.optional.map(({ question, notes }) => [question, notes.length])).toEqual([
      ["issuerRegime", 4],
    ]);
  });

  it("sem nota conferida, não há painel", async () => {
    const { batch } = await openBatch([["quebrada", "<NFe>"]]);
    expect(listIssuerQuestions(batch, [])).toEqual([]);
    expect(renderPanel(batch)).toBe("");
  });

  it("o painel não traz resposta marcada, e as notas vêm marcadas para desmarcar", async () => {
    const { batch } = await openBatch([INTERMEDIARY, NO_PIS_COFINS, WITHHELD]);
    const html = renderPanel(batch);
    const inputs = [...html.matchAll(/<input[^>]*>/g)].map(([input]) => input);
    const radios = inputs.filter((input) => input.includes('type="radio"'));
    const boxes = inputs.filter((input) => input.includes('type="checkbox"'));
    expect(radios).toHaveLength(3 + 4);
    expect(radios.filter((input) => input.includes("checked"))).toEqual([]);
    expect(boxes).toHaveLength(3);
    expect(boxes.every((input) => input.includes("checked"))).toBe(true);
    // O navegador não guarda a escolha para a próxima visita.
    expect(inputs.every((input) => /autocomplete="off"/i.test(input))).toBe(true);
    expect(html).toContain("Nestas 2 notas, o que vale para o PIS e a Cofins da operação?");
    expect(html).toContain("Notas atingidas: 2 de 2");
    expect(html).toContain("Opcional: conferir o regime que a nota declara");
    expect(html).not.toContain("Desfazer");
    // Sem escolha, o botão não aplica nada.
    expect(html.match(/<button[^>]*disabled=""[^>]*>Aplicar a/g)).toHaveLength(2);
  });

  it("a resposta dada mostra o selo e o Desfazer, e a de Não sei não mostra o selo", async () => {
    const { batch } = await openBatch([INTERMEDIARY]);
    const pending = findPending(batch, "digitalPlatform");
    const render = async (answer: string) => {
      const answers = [answerPending(pending, answer, 7)];
      return renderPanel(await apply(batch, answers), answers);
    };
    const known = await render("none");
    expect(known).toContain('<span class="confirmed-seal">Confirmado por você</span>');
    expect(known).toMatch(/<button[^>]*id="desfazer-7"[^>]*>Desfazer</);
    expect(known).toContain(">Desfazer todas</button>");
    const unknown = await render("unknown");
    expect(unknown).not.toContain("Confirmado por você");
    expect(unknown).toContain("Tudo continua como estava.");
    expect(unknown).toContain('id="desfazer-7"');
  });

  it("um lote com muitos emitentes mostra vinte de cada vez", async () => {
    const note = readFixture(NO_PIS_COFINS);
    const sources = Array.from({ length: 23 }, (_value, index): Source => {
      const taxId = `000000000${String(index + 1).padStart(5, "0")}`;
      return [`n${String(index).padStart(2, "0")}`, note.replaceAll("00000000000191", taxId)];
    });
    const html = renderPanel((await openBatch(sources)).batch);
    expect(html.match(/class="context-question"/g)).toHaveLength(20);
    expect(html).toContain("Mostrar mais emitentes (3)");
  });
});

describe("contexto confirmado no site — respostas", () => {
  it("a resposta revela a divergência, com a citação e o selo no detalhe e na lista", async () => {
    const { batch } = await openBatch([INTERMEDIARY, BANKING]);
    const answers = [answerPending(findPending(batch, "digitalPlatform"), "none", 1)];
    const next = await apply(batch, answers);
    expect(next.report.invoices.map(({ status }) => status)).toEqual([
      "divergencias",
      "nao_conferido",
    ]);
    expect(countChangedNotes(batch.report, next.report)).toBe(1);

    const [invoice, untouched] = next.report.invoices;
    const detail = renderToStaticMarkup(
      createElement(InvoiceDetailPanel, { invoice: invoice!, occurrenceLimit: 10 }),
    );
    expect(detail).toContain('<h3 class="confirmed-seal">Confirmado por você</h3>');
    expect(detail).toContain(
      "Nesta nota, houve plataforma digital na operação? <strong>Não houve plataforma digital</strong>",
    );
    expect(detail).toContain("Efeito: resolveu a dúvida desta pergunta.");
    expect(detail).toContain(
      "Conferido com base na sua confirmação: &quot;Não houve plataforma digital&quot;.",
    );
    const table = renderToStaticMarkup(createElement(InvoiceTable, { report: next.report }));
    expect(table.match(/confirmado por você/g)).toHaveLength(1);
    // A nota não atingida é a mesma, sem cópia nem nova conferência.
    expect(untouched).toBe(batch.report.invoices[1]);
    expect(renderAll(next)).not.toMatch(/comprovad|verificado por/i);
  });

  it("desmarcar uma nota a deixa fora, e a pergunta continua aberta só para ela", async () => {
    const { batch } = await openBatch([NO_PIS_COFINS, WITHHELD]);
    const pending = findPending(batch, "pisCofins");
    const [withheld, missing] = pending.notes;
    const answers = [answerPending(pending, "none", 1, [missing!.id])];
    const next = await apply(batch, answers);
    expect(next.report.invoices.map(({ confirmations }) => confirmations?.length)).toEqual([
      undefined,
      1,
    ]);
    expect(findPending(next, "pisCofins", answers).notes.map(({ id }) => id)).toEqual([
      withheld!.id,
    ]);
  });

  it("uma resposta pode abrir outra pergunta", async () => {
    const note = readFixture(INTERMEDIARY).replace(/<cTribNac>\d+/, "<cTribNac>100101");
    const { batch } = await openBatch([["corretagem", note]]);
    expect(listPending(batch).map(({ question }) => question)).toEqual(["digitalPlatform"]);
    const answers = [answerPending(listPending(batch)[0]!, "none", 1)];
    const next = await apply(batch, answers);
    expect(listPending(next, answers).map(({ question }) => question)).toEqual(["specificRegime"]);
  });

  it("o regime vale para o emitente e o período, e sobram só os meses sem resposta", async () => {
    const inMonth = (month: string): Source => [
      `mes-${month}`,
      readFixture(NO_PIS_COFINS).replace(/<dCompet>[^<]+/, `<dCompet>2026-${month}-15`),
    ];
    const { batch } = await openBatch(["02", "06", "10", "12"].map(inMonth));
    const [group] = listIssuerQuestions(batch, []);
    const pending = group!.optional[0]!;
    expect(pending.period).toEqual({ year: 2026, firstMonth: 1, lastMonth: 12 });

    const confirmation = createConfirmation(pending, "mei", [], {
      year: 2026,
      firstMonth: 6,
      lastMonth: 10,
    });
    const answers = [{ id: 1, issuerKey: pending.issuerKey, confirmation }];
    const next = await apply(batch, answers);
    expect(next.report.invoices.map(({ confirmations }) => confirmations !== undefined)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    // Conflito é aviso: o impacto e as divergências não mudam.
    expect(next.report.summary.divergentCount).toBe(batch.report.summary.divergentCount);
    const [after] = listIssuerQuestions(next, answers);
    expect(after!.optional.map(({ period, notes }) => [period, notes.length])).toEqual([
      [{ year: 2026, firstMonth: 1, lastMonth: 5 }, 1],
      [{ year: 2026, firstMonth: 11, lastMonth: 12 }, 1],
    ]);
    expect(after!.answered[0]!.notes).toHaveLength(2);
  });

  it("sem CNPJ nem CPF válido, o regime é perguntado por nota e em destaque", async () => {
    const note = readFixture("nfse-sem-destaque-setembro")
      .replaceAll("00000000000191", "0")
      .replace(/<opSimpNac>\d/g, "<opSimpNac>9");
    const { batch } = await openBatch([["sem-cnpj", note]]);
    const [group] = listIssuerQuestions(batch, []);
    expect(group?.key).toBe("");
    expect(group?.highlighted.map(({ question, period }) => [question, period])).toContainEqual([
      "issuerRegime",
      null,
    ]);
    expect(renderPanel(batch)).toContain("Emitente sem CNPJ nem CPF válido");
  });
});

describe("contexto confirmado no site — desfazer", () => {
  const LOTE = [INTERMEDIARY, BANKING, NO_PIS_COFINS, WITHHELD, "nfe-valida", INTERMEDIARY];
  /** Primeira resposta de cada pergunta que o lote abre, uma por vez. */
  async function answerAll(batch: ContextBatch, pick: (question: QuestionId) => string) {
    let current = batch;
    let answers: readonly GivenAnswer[] = [];
    const listAll = () =>
      listIssuerQuestions(current, answers).flatMap(({ highlighted, optional }) => [
        ...highlighted,
        ...optional,
      ]);
    for (let pending = listAll(); pending.length > 0; pending = listAll()) {
      const [next] = pending as [PendingQuestion];
      answers = [...answers, answerPending(next, pick(next.question), answers.length + 1)];
      current = await apply(current, answers);
    }
    return { current, answers };
  }

  it("Desfazer todas devolve o relatório original, sem reler nenhum arquivo", async () => {
    const { batch, states } = await openBatch(LOTE);
    const original = renderAll(batch);
    const { current, answers } = await answerAll(
      batch,
      (question) => CONTEXT_QUESTIONS[question].answers[0].id,
    );
    expect(answers.length).toBeGreaterThanOrEqual(4);
    expect(renderAll(current)).not.toBe(original);

    const reads = Object.values(states).map((state) => state.reads);
    const undone = await apply(current, []);
    expect(undone.report).toBe(batch.report);
    expect(renderAll(undone)).toBe(original);
    expect(Object.values(states).map((state) => state.reads)).toEqual(reads);
  });

  it("desfazer uma resposta dá o mesmo que nunca ter respondido, em qualquer ordem", async () => {
    const { batch } = await openBatch(LOTE);
    const { current, answers } = await answerAll(batch, (question) =>
      question === "issuerRegime" ? "mei" : "none",
    );
    for (const { id } of answers) {
      const others = answers.filter((answer) => answer.id !== id);
      const [undone, neverGiven] = await Promise.all([
        apply(current, others),
        apply(batch, others),
      ]);
      expect(renderAll(undone)).toBe(renderAll(neverGiven));
    }
  });

  it("só confere de novo as notas em que as respostas mudaram", async () => {
    const { batch, states } = await openBatch([INTERMEDIARY, BANKING, "nfe-valida"]);
    const first = answerPending(findPending(batch, "digitalPlatform"), "none", 1);
    const second = answerPending(findPending(batch, "specificRegime"), "none", 2);
    const listReads = () =>
      [INTERMEDIARY, BANKING, "nfe-valida"].map((name) => states[`${name}.xml`]!.reads);
    const afterFirst = await apply(batch, [first]);
    expect(listReads()).toEqual([2, 1, 1]);
    const afterSecond = await apply(afterFirst, [first, second]);
    expect(listReads()).toEqual([2, 2, 1]);
    await apply(afterSecond, [second]);
    expect(listReads()).toEqual([2, 2, 1]);
  });

  it("Não sei mantém tudo, sem reler a nota", async () => {
    const { batch, states } = await openBatch([INTERMEDIARY]);
    const next = await apply(batch, [
      answerPending(findPending(batch, "digitalPlatform"), "unknown", 1),
    ]);
    expect(next.report).toBe(batch.report);
    expect(states[`${INTERMEDIARY}.xml`]!.reads).toBe(1);
  });

  it("com detalhes acima do limite do lote, desfazer também volta ao original", async () => {
    const { batch } = await openBatch([INTERMEDIARY, "nfe-reducao-ausente", NO_PIS_COFINS], 4);
    expect(batch.report.summary.omittedOccurrences).toBeGreaterThan(0);
    const original = renderAll(batch);
    const { current } = await answerAll(batch, () => "none");
    const kept = current.report.invoices.reduce(
      (sum, { findings, notices }) => sum + findings.length + notices.length,
      0,
    );
    expect(kept).toBeLessThanOrEqual(4);
    expect(renderAll(await apply(current, []))).toBe(original);
  });

  it("arquivo que mudou ou sumiu fica com o resultado sem respostas, e a tela avisa", async () => {
    const { batch, states } = await openBatch([INTERMEDIARY, NO_PIS_COFINS]);
    const answers = [
      answerPending(findPending(batch, "digitalPlatform"), "none", 1),
      answerPending(findPending(batch, "pisCofins"), "none", 2),
    ];
    states[`${INTERMEDIARY}.xml`]!.content += " ";
    const next = await apply(batch, answers);
    expect(next.unreadable).toEqual([`${INTERMEDIARY}.xml`]);
    expect(next.report.invoices[0]).toBe(batch.report.invoices[0]);
    expect(next.report.invoices[1]!.confirmations).toHaveLength(1);
    expect(renderPanel(next, answers)).toContain("não foi possível ler de novo 1 nota");

    const undone = await apply(next, []);
    expect(undone.unreadable).toEqual([]);
    expect(undone.report).toBe(batch.report);
  });
});

describe("contexto confirmado no site — privacidade", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("responder, exportar e desfazer não usa rede, armazenamento, endereço nem console", async () => {
    const touched: string[] = [];
    const trap = (name: string) =>
      new Proxy(function trapped() {}, {
        get: (_target, key) => {
          touched.push(`${name}.${String(key)}`);
          return undefined;
        },
        set: (_target, key) => {
          touched.push(`${name}.${String(key)}=`);
          return true;
        },
        apply: () => touched.push(`${name}()`),
        construct: () => {
          touched.push(`new ${name}`);
          return {};
        },
      });
    for (const name of [
      "fetch",
      "XMLHttpRequest",
      "WebSocket",
      "EventSource",
      "localStorage",
      "sessionStorage",
      "indexedDB",
      "caches",
      "location",
      "history",
    ]) {
      vi.stubGlobal(name, trap(name));
    }
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation(() => {
        touched.push(`console.${method}`);
      });
    }

    const { batch } = await openBatch([INTERMEDIARY, NO_PIS_COFINS]);
    const answers = [answerPending(findPending(batch, "digitalPlatform"), "none", 1)];
    const next = await apply(batch, answers);
    renderAll(next);
    renderPanel(next, answers);
    await apply(next, []);
    expect(touched).toEqual([]);

    // A armadilha funciona.
    void fetch("x");
    expect(touched).toEqual(["fetch()"]);
  });

  it("a confirmação enviada ao núcleo leva só a pergunta, a resposta e o alcance", async () => {
    const { batch } = await openBatch([INTERMEDIARY]);
    const { confirmation }: { confirmation: ContextConfirmation } = answerPending(
      findPending(batch, "digitalPlatform"),
      "none",
      1,
    );
    expect(confirmation).toEqual({
      question: "digitalPlatform",
      answer: "none",
      scope: { noteIds: ["0"] },
    });
  });
});
