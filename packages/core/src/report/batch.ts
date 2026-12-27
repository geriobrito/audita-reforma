import { getManifest } from "@audita-reforma/dados";
import { CORE_VERSION } from "../rules/index.js";
import { getNoticeKind } from "../rules/tax-summary.js";
import type { AuditFinding, AuditResult, FindingSeverity } from "../types.js";
import { DEFAULT_BATCH_LIMITS } from "./types.js";
import type {
  BatchAuditReport,
  BatchFileErrorCode,
  BatchInvoiceReport,
  BatchSummary,
  InvoiceAuditStatus,
} from "./types.js";

const CBS_VALUE_FIELDS: ReadonlySet<string> = new Set([
  "IBSCBS.gIBSCBS.gCBS.vCBS",
  "IBSCBS.totCIBS.gCBS.vCBS",
]);
const IBS_VALUE_FIELDS: ReadonlySet<string> = new Set([
  "IBSCBS.gIBSCBS.gIBSUF.vIBSUF",
  "IBSCBS.gIBSCBS.gIBSMun.vIBSMun",
  "IBSCBS.gIBSCBS.vIBS",
  "IBSCBS.totCIBS.gIBS.gIBSUFTot.vIBSUF",
  "IBSCBS.totCIBS.gIBS.gIBSMunTot.vIBSMun",
  "IBSCBS.totCIBS.gIBS.vIBSTot",
]);

export interface ItemTaxDifferences {
  /** Soma líquida (encontrado − esperado): diferenças a mais e a menos se compensam. */
  readonly ibsDifferenceCents: bigint;
  readonly cbsDifferenceCents: bigint;
  /** Soma dos valores absolutos, sem compensação. */
  readonly ibsAbsoluteDifferenceCents: bigint;
  readonly cbsAbsoluteDifferenceCents: bigint;
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/**
 * Soma as diferenças monetárias, por item na NF-e e por nota na NFS-e, sem dupla contagem:
 * - CBS: vCBS (CR004 e CR104);
 * - IBS: vIBSUF, vIBSMun e o total deles, vIBS na NF-e (CR005) e vIBSTot na NFS-e (CR105 e CR106).
 *   Não se sobrepõem, porque o total é conferido contra as parcelas declaradas: a soma dos três
 *   equivale à diferença entre o total e o valor recalculado.
 * Ignora vDif, que já se reflete no imposto, CR006, para não misturar totalização com apuração, e
 * CR108, porque o imposto da NFS-e é recalculado sobre a base informada.
 * O impacto é só dos erros. Passe "warning" para somar à parte os achados que são aviso.
 */
export function sumItemTaxDifferences(
  findings: readonly AuditFinding[],
  severity: FindingSeverity = "error",
): ItemTaxDifferences {
  let ibsDifferenceCents = 0n;
  let cbsDifferenceCents = 0n;
  let ibsAbsoluteDifferenceCents = 0n;
  let cbsAbsoluteDifferenceCents = 0n;

  for (const finding of findings) {
    if (finding.severity !== severity || finding.differenceCents === undefined) {
      continue;
    }
    const difference = BigInt(finding.differenceCents);
    if (CBS_VALUE_FIELDS.has(finding.field)) {
      cbsDifferenceCents += difference;
      cbsAbsoluteDifferenceCents += absolute(difference);
    } else if (IBS_VALUE_FIELDS.has(finding.field)) {
      ibsDifferenceCents += difference;
      ibsAbsoluteDifferenceCents += absolute(difference);
    }
  }

  return {
    ibsDifferenceCents,
    cbsDifferenceCents,
    ibsAbsoluteDifferenceCents,
    cbsAbsoluteDifferenceCents,
  };
}

/** noticesCount: avisos da nota, incluindo os achados que são aviso, e não erro. */
export function classifyInvoiceStatus(
  errorCount: number,
  noticesCount: number,
): InvoiceAuditStatus {
  if (errorCount > 0) {
    return "divergencias";
  }
  if (noticesCount > 0) {
    return "nao_conferido";
  }
  return "ok";
}

export function createInvoiceReportFromAudit(
  filePath: string,
  displayPath: string,
  result: AuditResult,
): BatchInvoiceReport {
  const { errorCount, warningCount, noticesCount } = result.summary;
  const status = classifyInvoiceStatus(errorCount, warningCount + noticesCount);
  const warningNoticesCount = result.notices.filter(
    (notice) => getNoticeKind(notice) === "warning",
  ).length;
  const issuer = result.document.issuer ?? null;

  return {
    filePath,
    displayPath,
    status,
    documentType: result.document.documentType ?? "NF-e",
    accessKey: result.document.accessKey,
    number: result.document.number,
    series: result.document.series,
    issuedAt: result.document.issuedAt,
    competenceDate: result.document.competenceDate ?? null,
    issuerTaxId: issuer?.taxId ?? null,
    issuerTaxIdType: issuer?.taxIdType ?? null,
    issuerName: issuer?.name ?? null,
    findings: result.findings,
    notices: result.notices,
    error: null,
    findingsCount: result.findings.length,
    noticesCount: result.notices.length,
    ...(warningCount > 0 ? { warningsCount: warningCount } : {}),
    ...(warningNoticesCount > 0 ? { warningNoticesCount } : {}),
    omittedOccurrences: 0,
    taxes: result.taxes,
    ...sumItemTaxDifferences(result.findings),
    ...(result.confirmations !== undefined ? { confirmations: result.confirmations } : {}),
    duplicateOf: null,
  };
}

export function createErrorInvoiceReport(
  filePath: string,
  displayPath: string,
  code: BatchFileErrorCode,
  message: string,
): BatchInvoiceReport {
  return {
    filePath,
    displayPath,
    status: "erro",
    documentType: null,
    accessKey: null,
    number: null,
    series: null,
    issuedAt: null,
    competenceDate: null,
    issuerTaxId: null,
    issuerTaxIdType: null,
    issuerName: null,
    findings: [],
    notices: [],
    error: { code, message },
    findingsCount: 0,
    noticesCount: 0,
    omittedOccurrences: 0,
    taxes: [],
    ibsDifferenceCents: 0n,
    cbsDifferenceCents: 0n,
    ibsAbsoluteDifferenceCents: 0n,
    cbsAbsoluteDifferenceCents: 0n,
    duplicateOf: null,
  };
}

function hasSameResult(first: BatchInvoiceReport, other: BatchInvoiceReport): boolean {
  return (
    first.status === other.status &&
    first.findingsCount === other.findingsCount &&
    first.noticesCount === other.noticesCount &&
    first.warningsCount === other.warningsCount &&
    first.ibsDifferenceCents === other.ibsDifferenceCents &&
    first.cbsDifferenceCents === other.cbsDifferenceCents &&
    first.ibsAbsoluteDifferenceCents === other.ibsAbsoluteDifferenceCents &&
    first.cbsAbsoluteDifferenceCents === other.cbsAbsoluteDifferenceCents
  );
}

/** Marca as notas cuja chave de acesso já apareceu no lote. Nota sem chave nunca é repetida. */
function markDuplicateInvoices(
  invoices: readonly BatchInvoiceReport[],
): readonly BatchInvoiceReport[] {
  const firstByKey = new Map<string, BatchInvoiceReport>();
  return invoices.map((invoice) => {
    if (invoice.accessKey === null) {
      return invoice;
    }
    const first = firstByKey.get(invoice.accessKey);
    if (first === undefined) {
      firstByKey.set(invoice.accessKey, invoice);
      return invoice;
    }
    return {
      ...invoice,
      duplicateOf: { file: first.displayPath, hasSameResult: hasSameResult(first, invoice) },
    };
  });
}

/** Contadores por arquivo e somas por chave de acesso: a nota repetida não soma de novo. */
export function summarizeBatchInvoices(invoices: readonly BatchInvoiceReport[]): BatchSummary {
  let okCount = 0;
  let divergentCount = 0;
  let notCheckedCount = 0;
  let errorCount = 0;
  let duplicateCount = 0;
  let totalOccurrences = 0;
  let omittedOccurrences = 0;
  let totalIbsDifferenceCents = 0n;
  let totalCbsDifferenceCents = 0n;
  let totalIbsAbsoluteDifferenceCents = 0n;
  let totalCbsAbsoluteDifferenceCents = 0n;

  for (const invoice of invoices) {
    if (invoice.status === "ok") {
      okCount += 1;
    } else if (invoice.status === "divergencias") {
      divergentCount += 1;
    } else if (invoice.status === "nao_conferido") {
      notCheckedCount += 1;
    } else {
      errorCount += 1;
    }
    totalOccurrences += invoice.findingsCount + invoice.noticesCount;
    omittedOccurrences += invoice.omittedOccurrences;
    if (invoice.duplicateOf !== null) {
      duplicateCount += 1;
      continue;
    }
    totalIbsDifferenceCents += invoice.ibsDifferenceCents;
    totalCbsDifferenceCents += invoice.cbsDifferenceCents;
    totalIbsAbsoluteDifferenceCents += invoice.ibsAbsoluteDifferenceCents;
    totalCbsAbsoluteDifferenceCents += invoice.cbsAbsoluteDifferenceCents;
  }

  return {
    totalInvoices: invoices.length,
    okCount,
    divergentCount,
    notCheckedCount,
    errorCount,
    duplicateCount,
    totalOccurrences,
    omittedOccurrences,
    totalIbsDifferenceCents,
    totalCbsDifferenceCents,
    totalIbsAbsoluteDifferenceCents,
    totalCbsAbsoluteDifferenceCents,
  };
}

/** Acumula as notas de um lote sem guardar mais detalhes do que o limite de ocorrências. */
export interface BatchCollector {
  readonly add: (invoice: BatchInvoiceReport) => void;
  readonly build: (clientVersion?: string) => BatchAuditReport;
}

/**
 * Cria o acumulador de um lote. Os detalhes são descartados à medida que as notas entram, na
 * ordem dos arquivos, para que um lote hostil não esgote a memória; situação, contadores e somas
 * de cada nota já vêm calculados e não são afetados.
 */
export function createBatchCollector(
  maxOccurrences: number = DEFAULT_BATCH_LIMITS.maxOccurrences,
): BatchCollector {
  const invoices: BatchInvoiceReport[] = [];
  let remaining = Math.max(0, maxOccurrences);

  return {
    add: (invoice) => {
      const available = invoice.findings.length + invoice.notices.length;
      if (available <= remaining) {
        remaining -= available;
        invoices.push(invoice);
        return;
      }
      const findings = invoice.findings.slice(0, remaining);
      const notices = invoice.notices.slice(0, remaining - findings.length);
      const kept = findings.length + notices.length;
      remaining -= kept;
      invoices.push({
        ...invoice,
        findings,
        notices,
        omittedOccurrences: invoice.omittedOccurrences + available - kept,
      });
    },
    build: (clientVersion = CORE_VERSION) => {
      const manifest = getManifest();
      const markedInvoices = markDuplicateInvoices(invoices);
      return {
        cliVersion: clientVersion,
        coreVersion: CORE_VERSION,
        dataManifestVersion: manifest.schemaVersion,
        dataTables: manifest.entries.map((entry) => ({
          table: entry.table,
          documentVersion: entry.documentVersion,
          collectedAt: entry.collectedAt,
        })),
        occurrenceLimit: maxOccurrences,
        summary: summarizeBatchInvoices(markedInvoices),
        invoices: markedInvoices,
      };
    },
  };
}

export function buildBatchReport(
  invoices: readonly BatchInvoiceReport[],
  clientVersion: string = CORE_VERSION,
  maxOccurrences: number = DEFAULT_BATCH_LIMITS.maxOccurrences,
): BatchAuditReport {
  const collector = createBatchCollector(maxOccurrences);
  for (const invoice of invoices) {
    collector.add(invoice);
  }
  return collector.build(clientVersion);
}
