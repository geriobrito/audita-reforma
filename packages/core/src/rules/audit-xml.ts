import { findNoteAnswers } from "../context/confirmations.js";
import { keepErrors } from "../context/effects.js";
import type { NoteAnswers } from "../context/questions.js";
import type { AuditOptions, AuditResult, ParsedNfeDocumentMeta } from "../types.js";
import { extractNfe } from "../xml/nfe-extractor.js";
import { extractNfse, isNationalNfse } from "../xml/nfse-extractor.js";
import { parseXmlStrict } from "../xml/parser.js";
import { auditNfeWithAnswers } from "./index.js";
import { auditNfseWithAnswers } from "./nfse/index.js";

/** Audita com as respostas que atingem a nota. Sem nenhuma, é a auditoria de sempre. */
function auditWithContext<Note extends { readonly document: ParsedNfeDocumentMeta }>(
  note: Note,
  audit: (note: Note, answers: NoteAnswers) => AuditResult,
  { confirmations = [], noteId }: AuditOptions,
): AuditResult {
  const base = audit(note, {});
  const answers = findNoteAnswers(confirmations, note.document, noteId ?? null);
  return answers === null ? base : keepErrors(base, audit(note, answers));
}

/**
 * Confere uma NF-e (modelo 55) ou uma NFS-e nacional, conforme a raiz do XML. As confirmações do
 * usuário só mudam o que sairia como não conferido: nenhuma retira um erro.
 */
export function auditXml(xmlInput: string, options: AuditOptions = {}): AuditResult {
  const root = parseXmlStrict(xmlInput, options);
  return isNationalNfse(root)
    ? auditWithContext(extractNfse(root), auditNfseWithAnswers, options)
    : auditWithContext(extractNfe(root), auditNfeWithAnswers, options);
}
