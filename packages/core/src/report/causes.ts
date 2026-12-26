import { CAUSE_LINKS, getCauseKey } from "../rules/registry/cause-links.js";
import type { CauseKey } from "../rules/registry/cause-links.js";
import type { AuditFinding, AuditNotice, FindingSeverity, RuleCode } from "../types.js";
import { sumItemTaxDifferences } from "./batch.js";
import type { ItemTaxDifferences } from "./batch.js";
import { formatBigIntCentsBrl } from "./format-helpers.js";
import type { BatchInvoiceReport } from "./types.js";

/** Achados de uma mesma causa, no mesmo item ou na nota. */
export interface FindingCause {
  /** 1, 2, 3… na ordem dos achados da nota. */
  readonly number: number;
  /** Só quando há mais de uma ocorrência; sozinho, o achado já se explica pela mensagem. */
  readonly title: string | null;
  /** null quando vale para a nota inteira. A NFS-e não tem itens. */
  readonly itemNumber: number | null;
  readonly severity: FindingSeverity;
  /** Os mesmos objetos da nota, na ordem original. */
  readonly findings: readonly AuditFinding[];
  /** Avisos e partes não conferidas ligados à causa. */
  readonly notices: readonly AuditNotice[];
  /**
   * Parte desta causa no impacto da nota (ver sumItemTaxDifferences). null quando nenhum campo dela
   * entra na soma ou quando a nota tem ocorrências omitidas, que poderiam faltar aqui.
   */
  readonly impact: ItemTaxDifferences | null;
}

export interface InvoiceCauses {
  readonly causes: readonly FindingCause[];
  /** Avisos sem ligação com achado. */
  readonly otherNotices: readonly AuditNotice[];
}

type GroupedInvoice = Pick<BatchInvoiceReport, "findings" | "notices" | "omittedOccurrences">;

/** A causa e a posição de cada ocorrência dela em `findings` e `notices` da nota. */
export interface IndexedCause {
  readonly cause: FindingCause;
  readonly findingIndexes: readonly number[];
  readonly noticeIndexes: readonly number[];
}

/** "A", "A e B" ou "A, b e c": as siglas mantêm a maiúscula. */
function joinTitles(titles: readonly string[]): string {
  const parts = titles.map((title, index) =>
    index > 0 && /^\p{Lu}\p{Ll}/u.test(title)
      ? title.charAt(0).toLowerCase() + title.slice(1)
      : title,
  );
  return parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

function buildTitle(findings: readonly AuditFinding[]): string | null {
  const titles = findings.flatMap((finding) => {
    const key = getCauseKey(finding);
    const link = key !== undefined ? CAUSE_LINKS.get(key) : undefined;
    return link ? [link.title] : [];
  });
  return titles.length > 0 ? joinTitles([...new Set(titles)]) : null;
}

function buildImpact(
  findings: readonly AuditFinding[],
  omittedOccurrences: number,
): ItemTaxDifferences | null {
  if (omittedOccurrences > 0) {
    return null;
  }
  const impact = sumItemTaxDifferences(findings);
  return impact.ibsAbsoluteDifferenceCents > 0n || impact.cbsAbsoluteDifferenceCents > 0n
    ? impact
    : null;
}

/**
 * Junta as ocorrências do mesmo item ligadas em CAUSE_LINKS. Devolve, para cada uma, a posição da
 * primeira do grupo.
 */
function linkOccurrences(occurrences: readonly (AuditFinding | AuditNotice)[]): readonly number[] {
  const parents = occurrences.map((_, index) => index);
  const findRoot = (start: number): number => {
    let root = start;
    while (parents[root]! !== root) {
      parents[root] = parents[parents[root]!]!;
      root = parents[root]!;
    }
    return root;
  };
  const join = (a: number, b: number): void => {
    const rootA = findRoot(a);
    const rootB = findRoot(b);
    parents[Math.max(rootA, rootB)] = Math.min(rootA, rootB);
  };

  const keys = occurrences.map(getCauseKey);
  const positionsByItem = new Map<number | null, Map<CauseKey, number>>();
  occurrences.forEach(({ itemNumber }, index) => {
    const key = keys[index];
    if (key === undefined) {
      return;
    }
    const positions = positionsByItem.get(itemNumber) ?? new Map<CauseKey, number>();
    positionsByItem.set(itemNumber, positions);
    if (!positions.has(key)) {
      positions.set(key, index);
    }
  });
  occurrences.forEach(({ itemNumber }, index) => {
    const key = keys[index];
    const link = key !== undefined ? CAUSE_LINKS.get(key) : undefined;
    for (const related of link?.related ?? []) {
      const position = positionsByItem.get(itemNumber)?.get(related);
      if (position !== undefined) {
        join(index, position);
      }
    }
  });
  return occurrences.map((_, index) => findRoot(index));
}

type OccurrenceGroup = Pick<IndexedCause, "findingIndexes" | "noticeIndexes">;

/** Posições das ocorrências de cada causa, na ordem das causas. */
function groupOccurrences({ findings, notices }: GroupedInvoice): readonly OccurrenceGroup[] {
  if (findings.length === 0) {
    return [];
  }
  // Os achados vêm primeiro: a primeira ocorrência de um grupo com achado é sempre um achado.
  const roots = linkOccurrences([...findings, ...notices]);
  const groups = new Map<number, { findingIndexes: number[]; noticeIndexes: number[] }>();
  roots.forEach((root, index) => {
    if (root >= findings.length) {
      return;
    }
    const group = groups.get(root) ?? { findingIndexes: [], noticeIndexes: [] };
    groups.set(root, group);
    if (index < findings.length) {
      group.findingIndexes.push(index);
    } else {
      group.noticeIndexes.push(index - findings.length);
    }
  });
  return [...groups.values()];
}

/** Número da causa de cada ocorrência da nota. Aviso sem ligação com achado não tem causa. */
export function numberCauses(invoice: GroupedInvoice): {
  readonly byFinding: ReadonlyMap<number, number>;
  readonly byNotice: ReadonlyMap<number, number>;
} {
  const byFinding = new Map<number, number>();
  const byNotice = new Map<number, number>();
  groupOccurrences(invoice).forEach(({ findingIndexes, noticeIndexes }, position) => {
    findingIndexes.forEach((index) => byFinding.set(index, position + 1));
    noticeIndexes.forEach((index) => byNotice.set(index, position + 1));
  });
  return { byFinding, byNotice };
}

/** Agrupa como groupByCause, com a posição de cada ocorrência na nota. */
export function indexCauses(invoice: GroupedInvoice): readonly IndexedCause[] {
  const { findings, notices, omittedOccurrences } = invoice;
  return groupOccurrences(invoice).map(({ findingIndexes, noticeIndexes }, position) => {
    const causeFindings = findingIndexes.map((index) => findings[index]!);
    const causeNotices = noticeIndexes.map((index) => notices[index]!);
    return {
      cause: {
        number: position + 1,
        title: causeFindings.length + causeNotices.length > 1 ? buildTitle(causeFindings) : null,
        itemNumber: causeFindings[0]!.itemNumber,
        severity: causeFindings.some(({ severity }) => severity === "error") ? "error" : "warning",
        findings: causeFindings,
        notices: causeNotices,
        impact: buildImpact(causeFindings, omittedOccurrences),
      },
      findingIndexes,
      noticeIndexes,
    };
  });
}

/**
 * Agrupa os achados da nota por causa, com os avisos ligados a eles. Cada ocorrência aparece uma
 * única vez, então a soma do impacto das causas é o impacto da nota. Só se juntam ocorrências com
 * relação registrada; as copiadas ou lidas de um arquivo ficam cada uma na própria causa.
 */
export function groupByCause(invoice: GroupedInvoice): InvoiceCauses {
  const indexed = indexCauses(invoice);
  const linkedNotices = new Set(indexed.flatMap(({ noticeIndexes }) => noticeIndexes));
  return {
    causes: indexed.map(({ cause }) => cause),
    otherNotices: invoice.notices.filter((_, index) => !linkedNotices.has(index)),
  };
}

/** Regras de código: a tabela ou a lei diz o que é aceito, mas não qual código a operação deveria ter. */
const CRITERION_RULES: ReadonlySet<RuleCode> = new Set([
  "CR002",
  "CR003",
  "CR102",
  "CR103",
  "CR109",
]);

/** O que `expected` traz: o valor exigido ou calculado, ou só o que a regra aceita. */
export type ExpectedKind = "value" | "criterion";

export function getExpectedKind({ ruleCode }: Pick<AuditFinding, "ruleCode">): ExpectedKind {
  return CRITERION_RULES.has(ruleCode) ? "criterion" : "value";
}

/** Esperado, encontrado e diferença de um campo, com os textos usados no site e na CLI. */
export interface FindingComparison {
  readonly expectedLabel: "Esperado" | "A regra aceita";
  readonly expected: string;
  readonly found: string;
  readonly difference: string;
}

export function describeFindingComparison(finding: AuditFinding): FindingComparison {
  const { expected, found, differenceCents } = finding;
  return {
    expectedLabel: getExpectedKind(finding) === "criterion" ? "A regra aceita" : "Esperado",
    expected: expected ?? "-",
    found: found ?? "-",
    difference:
      differenceCents !== undefined
        ? formatBigIntCentsBrl(differenceCents, { showPositiveSign: true })
        : "não se aplica",
  };
}

/** Impacto da causa em uma linha, com os textos usados no site e na CLI. */
export function describeCauseImpact(
  { impact }: Pick<FindingCause, "impact">,
  omittedOccurrences: number,
): string {
  if (omittedOccurrences > 0) {
    return "Diferença em reais desta causa não calculada: a nota tem ocorrências sem detalhe.";
  }
  if (impact === null) {
    return "Esta causa não entra na soma do impacto em reais.";
  }
  const { ibsDifferenceCents: ibs, cbsDifferenceCents: cbs } = impact;
  const ibsAbsolute = impact.ibsAbsoluteDifferenceCents;
  const cbsAbsolute = impact.cbsAbsoluteDifferenceCents;
  const signed = (cents: bigint) => formatBigIntCentsBrl(cents, { showPositiveSign: true });
  const parts = [
    ...(ibsAbsolute > 0n ? [`IBS ${signed(ibs)}`] : []),
    ...(cbsAbsolute > 0n ? [`CBS ${signed(cbs)}`] : []),
    ...(ibsAbsolute > 0n && cbsAbsolute > 0n ? [`Total ${signed(ibs + cbs)}`] : []),
  ];
  const net = ibs + cbs;
  const absolute = ibsAbsolute + cbsAbsolute;
  // Diferenças a mais e a menos se anulam na líquida: a absoluta mostra o tamanho delas.
  const compensation =
    (net < 0n ? -net : net) === absolute
      ? ""
      : ` (sem compensar: ${formatBigIntCentsBrl(absolute)})`;
  return `Diferença entre o destacado e o recalculado: ${parts.join(" | ")}${compensation}`;
}
