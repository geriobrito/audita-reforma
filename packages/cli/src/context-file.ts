import fs from "node:fs";
import path from "node:path";
import { CONTEXT_QUESTIONS, readCnpj, readCpf } from "@audita-reforma/core";
import type { ContextConfirmation, QuestionId } from "@audita-reforma/core";
import {
  CliInputError,
  SafeFileReadError,
  normalizePathKey,
  readXmlFileSafely,
} from "./scanner.js";

export const CONTEXT_LIMITS = {
  maxFileBytes: 2 * 1024 * 1024,
  maxConfirmations: 1_000,
  maxFilesPerConfirmation: 5_000,
} as const;

const SCHEMA_VERSION = 1;
const MAX_ECHO_LENGTH = 120;

/** Uma resposta para um emitente e período, ou para uma única nota. */
export interface ContextEntry {
  /** Onde a resposta está no arquivo, para as mensagens. */
  readonly place: string;
  /** Nota citada: o texto como veio e a chave que a identifica no lote. Null na resposta por emitente. */
  readonly note: { readonly file: string; readonly id: string } | null;
  readonly confirmation: ContextConfirmation;
}

function fail(reason: string): never {
  throw new CliInputError(
    "CONTEXT_FILE_INVALID",
    `Arquivo de contexto recusado: ${reason} Nenhuma nota foi conferida.`,
  );
}

/** Trecho do arquivo, que é entrada hostil, em uma linha curta e sem caracteres de controle. */
function quote(text: string): string {
  const clean = text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "\uFFFD");
  return `"${clean.length > MAX_ECHO_LENGTH ? `${clean.slice(0, MAX_ECHO_LENGTH)}…` : clean}"`;
}

/** Identificação da nota no lote. O caminho só é comparado, nunca aberto. */
export function buildNoteId(filePath: string, cwd: string): string {
  return normalizePathKey(path.resolve(cwd, filePath));
}

type JsonObject = Readonly<Record<string, unknown>>;

/** Objeto que tem exatamente os campos esperados. */
function readObject(value: unknown, place: string, fields: readonly string[]): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(`${place} deve ser um objeto com ${fields.join(", ")}.`);
  }
  const unknownField = Object.keys(value).find((key) => !fields.includes(key));
  if (unknownField !== undefined) {
    fail(
      `${place} tem o campo desconhecido ${quote(unknownField)}. Campos aceitos: ${fields.join(", ")}.`,
    );
  }
  const missingField = fields.find((field) => !Object.hasOwn(value, field));
  if (missingField !== undefined) {
    fail(`${place}: falta o campo ${missingField}.`);
  }
  return value as JsonObject;
}

function readList(value: unknown, place: string, limit: number): readonly unknown[] {
  if (!Array.isArray(value)) {
    fail(`${place} deve ser uma lista.`);
  }
  if (value.length > limit) {
    fail(`${place} tem ${value.length} entradas, e o limite é ${limit}.`);
  }
  return value;
}

function readOption(value: unknown, place: string, options: readonly string[]): string {
  if (typeof value !== "string" || !options.includes(value)) {
    fail(
      `${place} deve ser um destes valores: ${options.join(", ")}.${typeof value === "string" ? ` Veio ${quote(value)}.` : ""}`,
    );
  }
  return value;
}

function readInteger(value: unknown, place: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    fail(`${place} deve ser um número inteiro de ${min} a ${max}, sem aspas.`);
  }
  return value;
}

/**
 * Recusa o mesmo campo repetido em um objeto: JSON.parse ficaria com o último valor, sem avisar.
 * O texto já é JSON válido, então basta olhar as aspas, as chaves e os dois-pontos.
 */
function rejectRepeatedKeys(json: string): void {
  const openObjects: Set<string>[] = [];
  let lastText = "";
  for (const [token] of json.matchAll(/"[^"\\]*(?:\\.[^"\\]*)*"|[{}:]/g)) {
    if (token === "{") {
      openObjects.push(new Set());
    } else if (token === "}") {
      openObjects.pop();
    } else if (token === ":") {
      const key = JSON.parse(lastText) as string;
      const keys = openObjects.at(-1)!;
      if (keys.has(key)) {
        fail(`o campo ${quote(key)} aparece duas vezes no mesmo objeto.`);
      }
      keys.add(key);
    } else {
      lastText = token;
    }
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (err) {
    const position = /at position (\d+)/.exec((err as Error).message)?.[1];
    const line =
      position !== undefined ? text.slice(0, Number(position)).split("\n").length : null;
    return fail(
      `o conteúdo não é um JSON válido em UTF-8${line !== null ? ` (veja a linha ${line})` : ""}.`,
    );
  }
}

function readIssuerScope(value: unknown, place: string): ContextConfirmation["scope"] {
  const fields = ["issuerTaxId", "year", "firstMonth", "lastMonth"];
  const scope = readObject(value, place, fields);
  const taxId =
    typeof scope.issuerTaxId === "string"
      ? scope.issuerTaxId.replace(/[.\-/\s]/g, "").toUpperCase()
      : null;
  const issuerTaxId = readCnpj(taxId) ?? readCpf(taxId);
  if (issuerTaxId === null) {
    fail(`${place}.issuerTaxId deve ser um CNPJ ou CPF completo, entre aspas.`);
  }
  const year = readInteger(scope.year, `${place}.year`, 2000, 2100);
  const firstMonth = readInteger(scope.firstMonth, `${place}.firstMonth`, 1, 12);
  const lastMonth = readInteger(scope.lastMonth, `${place}.lastMonth`, 1, 12);
  if (firstMonth > lastMonth) {
    fail(`${place}: firstMonth não pode vir depois de lastMonth.`);
  }
  return { issuerTaxId, year, firstMonth, lastMonth };
}

function readNotes(
  value: unknown,
  place: string,
  cwd: string,
): readonly { readonly place: string; readonly file: string; readonly id: string }[] {
  const { files } = readObject(value, place, ["files"]);
  const list = readList(files, `${place}.files`, CONTEXT_LIMITS.maxFilesPerConfirmation);
  if (list.length === 0) {
    fail(`${place}.files está vazia.`);
  }
  return list.map((file, index) => {
    const filePlace = `${place}.files[${index}]`;
    if (typeof file !== "string" || file.trim() === "") {
      fail(`${filePlace} deve ser o caminho de uma nota, entre aspas.`);
    }
    return { place: filePlace, file, id: buildNoteId(file, cwd) };
  });
}

function readEntries(value: unknown, place: string, cwd: string): readonly ContextEntry[] {
  const given = readObject(value, place, ["question", "answer", "scope"]);
  const question = readOption(
    given.question,
    `${place}.question`,
    Object.keys(CONTEXT_QUESTIONS),
  ) as QuestionId;
  const answer = readOption(
    given.answer,
    `${place}.answer`,
    CONTEXT_QUESTIONS[question].answers.map(({ id }) => id),
  );
  const scopePlace = `${place}.scope`;
  // Pergunta, resposta e alcance já conferidos em conjunto: é o que o tipo do núcleo exige.
  const toConfirmation = (scope: ContextConfirmation["scope"]) =>
    ({ question, answer, scope }) as ContextConfirmation;

  // O regime vale por emitente e período; por nota, só quando ela não traz CNPJ nem CPF válido.
  const isPerNote =
    typeof given.scope === "object" && given.scope !== null && Object.hasOwn(given.scope, "files");
  if (question === "issuerRegime" && !isPerNote) {
    const scope = readIssuerScope(given.scope, scopePlace);
    return [{ place, note: null, confirmation: toConfirmation(scope) }];
  }
  return readNotes(given.scope, scopePlace, cwd).map(({ place: filePlace, file, id }) => ({
    place: filePlace,
    note: { file, id },
    confirmation: toConfirmation({ noteIds: [id] }),
  }));
}

/** O que a resposta atinge, em partes: cada nota, ou cada mês do emitente. */
function listTargets({ note, confirmation: { question, scope } }: ContextEntry): string[] {
  if (note !== null || "noteIds" in scope) {
    return [JSON.stringify([question, note?.id])];
  }
  const { issuerTaxId, year, firstMonth, lastMonth } = scope;
  return Array.from({ length: lastMonth - firstMonth + 1 }, (_value, index) =>
    JSON.stringify([question, issuerTaxId, year, firstMonth + index]),
  );
}

/** Duas respostas para a mesma pergunta e a mesma nota não dizem qual vale, nem quando são iguais. */
function rejectRepeatedAnswers(entries: readonly ContextEntry[]): void {
  const placeByTarget = new Map<string, string>();
  for (const entry of entries) {
    for (const target of listTargets(entry)) {
      const first = placeByTarget.get(target);
      if (first !== undefined) {
        const what = entry.note === null ? "o mesmo emitente e mês" : "a mesma nota";
        fail(
          `resposta duplicada. ${first} e ${entry.place} respondem à pergunta ${entry.confirmation.question} para ${what}.`,
        );
      }
      placeByTarget.set(target, entry.place);
    }
  }
}

export function parseContext(text: string, cwd: string): readonly ContextEntry[] {
  const json = text.replace(/^\uFEFF/, "");
  const parsed = parseJson(json);
  rejectRepeatedKeys(json);
  const root = readObject(parsed, "o arquivo", ["schemaVersion", "confirmations"]);
  if (root.schemaVersion !== SCHEMA_VERSION) {
    fail(`schemaVersion deve ser ${SCHEMA_VERSION}.`);
  }
  const entries = readList(
    root.confirmations,
    "confirmations",
    CONTEXT_LIMITS.maxConfirmations,
  ).flatMap((item, index) => readEntries(item, `confirmations[${index}]`, cwd));
  rejectRepeatedAnswers(entries);
  return entries;
}

/** Lê e confere o arquivo inteiro antes de qualquer nota. */
export function readContextFile(contextPath: string, cwd: string): readonly ContextEntry[] {
  let text: string;
  try {
    text = readXmlFileSafely(path.resolve(cwd, contextPath), CONTEXT_LIMITS.maxFileBytes);
  } catch (err) {
    if (err instanceof SafeFileReadError) {
      fail(err.message);
    }
    throw err;
  }
  return parseContext(text, cwd);
}

/** Recusa nota citada que não está no lote: a resposta seria ignorada sem ninguém perceber. */
export function rejectMissingNotes(
  entries: readonly ContextEntry[],
  noteIds: ReadonlySet<string>,
): void {
  const missing = entries.find(({ note }) => note !== null && !noteIds.has(note.id));
  if (missing !== undefined) {
    fail(
      `${missing.place} cita a nota ${quote(missing.note!.file)}, que não está entre os arquivos conferidos. Use o caminho como aparece no relatório.`,
    );
  }
}

/** Se os dois caminhos levam ao mesmo arquivo, inclusive por link. */
export function isSameFile(first: string, second: string, cwd: string): boolean {
  const [a, b] = [first, second].map((file) =>
    fs.statSync(path.resolve(cwd, file), { throwIfNoEntry: false, bigint: true }),
  );
  return a !== undefined && b !== undefined && a.dev === b.dev && a.ino === b.ino;
}
