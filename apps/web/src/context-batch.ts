import {
  DEFAULT_BATCH_LIMITS,
  auditXml,
  createBatchCollector,
  createInvoiceReportFromAudit,
  isNoteReached,
  listContextQuestions,
} from "@audita-reforma/core";
import type {
  ApplicableQuestion,
  BatchAuditReport,
  BatchInvoiceReport,
  ContextConfirmation,
} from "@audita-reforma/core";
import { WEB_VERSION, getFingerprint, yieldToMainThread } from "./web-batch";
import type { AuditedNote } from "./web-batch";

/** Resultado de uma nota com as respostas que a atingem. */
interface ConfirmedNote {
  readonly answersKey: string;
  readonly invoice: BatchInvoiceReport;
  readonly questions: readonly ApplicableQuestion[];
}

/** Lote aberto na tela. Fica só na memória: recarregar a página ou limpar o lote apaga tudo. */
export interface ContextBatch {
  /** Resultado sem nenhuma resposta: é para ele que "Desfazer" volta. */
  readonly baseReport: BatchAuditReport;
  readonly notes: readonly AuditedNote[];
  /** Só as notas atingidas por alguma resposta. */
  readonly confirmed: ReadonlyMap<string, ConfirmedNote>;
  /** Resultado com as respostas, que a tela mostra e exporta. */
  readonly report: BatchAuditReport;
  /** Notas que não puderam ser lidas de novo; nelas vale o resultado sem respostas. */
  readonly unreadable: readonly string[];
}

export function createContextBatch(
  baseReport: BatchAuditReport,
  notes: readonly AuditedNote[],
): ContextBatch {
  return { baseReport, notes, confirmed: new Map(), report: baseReport, unreadable: [] };
}

/** Perguntas abertas na nota, já com as respostas dadas: uma resposta pode abrir outra pergunta. */
export function getOpenQuestions(
  batch: ContextBatch,
  note: AuditedNote,
): readonly ApplicableQuestion[] {
  return batch.confirmed.get(note.id)?.questions ?? note.questions;
}

/** Lê a nota de novo e confere com as respostas; null se o arquivo mudou ou não abre mais. */
async function auditAgain(
  note: AuditedNote,
  displayPath: string,
  confirmations: readonly ContextConfirmation[],
): Promise<Omit<ConfirmedNote, "answersKey"> | null> {
  try {
    const text = await note.file.text();
    if (getFingerprint(text) !== note.fingerprint) {
      return null;
    }
    const result = auditXml(text, {
      maxXmlBytes: DEFAULT_BATCH_LIMITS.maxFileBytes,
      confirmations,
      noteId: note.id,
    });
    return {
      invoice: createInvoiceReportFromAudit(displayPath, displayPath, result),
      questions: listContextQuestions(result),
    };
  } catch {
    return null;
  }
}

/**
 * Aplica as respostas ao lote. Só as notas em que elas mudaram são conferidas de novo; as que ficam
 * sem resposta voltam ao resultado original, sem reler o arquivo.
 */
export async function applyConfirmations(
  batch: ContextBatch,
  confirmations: readonly ContextConfirmation[],
  { yieldEvery = 25 }: { readonly yieldEvery?: number } = {},
): Promise<ContextBatch> {
  const { baseReport, notes } = batch;
  const noteById = new Map(notes.map((note) => [note.id, note]));
  const collector = createBatchCollector(baseReport.occurrenceLimit);
  const confirmed = new Map<string, ConfirmedNote>();
  const unreadable: string[] = [];
  let auditedCount = 0;

  for (const [index, baseInvoice] of baseReport.invoices.entries()) {
    const id = String(index);
    const note = noteById.get(id);
    // "Não sei" vale o mesmo que não responder.
    const reaching =
      note === undefined
        ? []
        : confirmations.filter(
            (item) => item.answer !== "unknown" && isNoteReached(item, note.document, id),
          );
    if (note === undefined || reaching.length === 0) {
      collector.add(baseInvoice);
      continue;
    }

    const answersKey = JSON.stringify(
      reaching.map(({ question, answer }) => `${question}=${answer}`).sort(),
    );
    const previous = batch.confirmed.get(id);
    if (previous?.answersKey === answersKey) {
      confirmed.set(id, previous);
      collector.add(previous.invoice);
      continue;
    }

    const audited = await auditAgain(note, baseInvoice.displayPath, reaching);
    if (audited === null) {
      unreadable.push(baseInvoice.displayPath);
      collector.add(baseInvoice);
    } else {
      confirmed.set(id, { answersKey, ...audited });
      collector.add(audited.invoice);
    }
    auditedCount += 1;
    if (yieldEvery > 0 && auditedCount % yieldEvery === 0) {
      await yieldToMainThread();
    }
  }

  if (confirmed.size === 0) {
    return { ...createContextBatch(baseReport, notes), unreadable };
  }
  const report = collector.build(WEB_VERSION);
  // Guarda a versão do relatório, em que os detalhes acima do limite do lote já saíram.
  for (const [id, item] of confirmed) {
    confirmed.set(id, { ...item, invoice: report.invoices[Number(id)]! });
  }
  return { baseReport, notes, confirmed, report, unreadable };
}

const listMessages = ({ findings, notices }: BatchInvoiceReport): string =>
  JSON.stringify([...findings, ...notices].map(({ message }) => message));

/** Quantas notas têm situação ou ocorrências diferentes entre dois resultados do mesmo lote. */
export function countChangedNotes(before: BatchAuditReport, after: BatchAuditReport): number {
  return after.invoices.filter((invoice, index) => {
    const previous = before.invoices[index]!;
    return (
      invoice.findings !== previous.findings &&
      (invoice.status !== previous.status || listMessages(invoice) !== listMessages(previous))
    );
  }).length;
}
