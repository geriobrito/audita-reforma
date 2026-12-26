import { formatBigIntCentsBrl, formatCount } from "./format-helpers.js";
import type { BatchAuditReport, BatchInvoiceReport } from "./types.js";

/** Diferença de um tributo, ou do total, já em reais. */
export interface BatchImpactRow {
  readonly label: "IBS" | "CBS" | "Total";
  /** Com sinal: positiva quando as notas destacaram mais que o recalculado. */
  readonly net: string;
  readonly absolute: string;
}

/** Impacto em reais das divergências do lote, com os textos usados no site e na CLI. */
export interface BatchImpact {
  /** Vazio quando nenhum arquivo do lote pôde ser conferido. */
  readonly rows: readonly BatchImpactRow[];
  readonly headline: string;
  /** O que o número significa; null quando não há número. */
  readonly explanation: string | null;
  /** O que ficou fora da soma. Com algum item, o impacto pode estar incompleto. */
  readonly caveats: readonly string[];
}

function hasValueDifference(invoice: BatchInvoiceReport): boolean {
  return invoice.ibsAbsoluteDifferenceCents > 0n || invoice.cbsAbsoluteDifferenceCents > 0n;
}

/** Base da NFS-e divergente (CR108): o imposto foi recalculado sobre a base informada. */
function hasBaseDivergence(invoice: BatchInvoiceReport): boolean {
  return invoice.findings.some(({ ruleCode }) => ruleCode === "CR108");
}

function buildRow(
  label: BatchImpactRow["label"],
  netCents: bigint,
  absoluteCents: bigint,
): BatchImpactRow {
  return {
    label,
    net: formatBigIntCentsBrl(netCents, { showPositiveSign: true }),
    absolute: formatBigIntCentsBrl(absoluteCents),
  };
}

function buildHeadline(netCents: bigint, absoluteCents: bigint, isComplete: boolean): string {
  if (netCents !== 0n) {
    const amount = formatBigIntCentsBrl(netCents < 0n ? -netCents : netCents);
    return `Na soma líquida, as notas destacaram ${amount} a ${netCents > 0n ? "mais" : "menos"} que o recalculado.`;
  }
  if (absoluteCents > 0n) {
    return "As diferenças a mais e a menos se anulam na líquida. A absoluta mostra o tamanho dos erros.";
  }
  return isComplete
    ? "Nenhuma divergência de valor encontrada."
    : "Nenhuma divergência no valor do IBS e da CBS dos itens ou serviços, no que foi possível conferir.";
}

function buildExplanation(valueDivergentCount: number): string {
  const scope =
    valueDivergentCount === 0
      ? ""
      : valueDivergentCount === 1
        ? ", só na nota com divergência de valor"
        : `, só nas ${formatCount(valueDivergentCount, "nota", "notas")} com divergência de valor`;
  return `É a diferença entre o destacado nas notas e o recalculado pelas regras${scope}. Não indica economia nem crédito.`;
}

function buildCaveats(report: BatchAuditReport): readonly string[] {
  const { notCheckedCount, errorCount } = report.summary;
  const divergent = report.invoices.filter((invoice) => invoice.status === "divergencias");
  const wrongBaseCount = divergent.filter(hasBaseDivergence).length;
  const outsideSumCount = divergent.filter(
    (invoice) => !hasValueDifference(invoice) && !hasBaseDivergence(invoice),
  ).length;
  const partialCount = divergent.filter(
    ({ noticesCount, warningNoticesCount = 0 }) => noticesCount > warningNoticesCount,
  ).length;
  const count = (value: number, singular: string, plural: string): readonly string[] =>
    value === 0 ? [] : [`${formatCount(value, singular, plural)}.`];
  return [
    ...count(
      notCheckedCount,
      "nota não conferida ficou fora da soma",
      "notas não conferidas ficaram fora da soma",
    ),
    ...count(
      outsideSumCount,
      "nota tem divergência que não entra na soma, como grupo ausente, código inválido, total divergente ou alíquota nominal errada",
      "notas têm divergência que não entra na soma, como grupo ausente, código inválido, total divergente ou alíquota nominal errada",
    ),
    ...count(
      wrongBaseCount,
      "NFS-e tem base de cálculo divergente, que não entra na soma: o impacto dela pode ser maior",
      "NFS-e têm base de cálculo divergente, que não entra na soma: o impacto delas pode ser maior",
    ),
    ...count(
      partialCount,
      "nota com divergência também tem partes não conferidas",
      "notas com divergência também têm partes não conferidas",
    ),
    ...count(
      errorCount,
      "arquivo com erro não pôde ser conferido",
      "arquivos com erro não puderam ser conferidos",
    ),
  ];
}

/**
 * Resume o impacto em reais das divergências de valor e diz o que ficou fora da
 * soma. Usa as somas do resumo, em que a nota repetida entra uma vez só. Lote vazio devolve null.
 */
export function describeBatchImpact(report: BatchAuditReport): BatchImpact | null {
  const { summary } = report;
  if (summary.totalInvoices === 0) {
    return null;
  }
  if (summary.errorCount === summary.totalInvoices) {
    return {
      rows: [],
      headline: "Impacto não calculado: nenhum arquivo do lote pôde ser conferido.",
      explanation: null,
      caveats: [],
    };
  }

  const netCents = summary.totalIbsDifferenceCents + summary.totalCbsDifferenceCents;
  const absoluteCents =
    summary.totalIbsAbsoluteDifferenceCents + summary.totalCbsAbsoluteDifferenceCents;
  const caveats = buildCaveats(report);
  const valueDivergentCount = report.invoices.filter(
    (invoice) => invoice.duplicateOf === null && hasValueDifference(invoice),
  ).length;
  return {
    rows: [
      buildRow("IBS", summary.totalIbsDifferenceCents, summary.totalIbsAbsoluteDifferenceCents),
      buildRow("CBS", summary.totalCbsDifferenceCents, summary.totalCbsAbsoluteDifferenceCents),
      buildRow("Total", netCents, absoluteCents),
    ],
    headline: buildHeadline(netCents, absoluteCents, caveats.length === 0),
    explanation: buildExplanation(valueDivergentCount),
    caveats,
  };
}
