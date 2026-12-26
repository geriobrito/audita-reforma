import { formatBigIntCentsBrl, formatRateScale4Percent } from "@audita-reforma/core";
import type {
  AuditNotice,
  TaxRateSummary,
  TaxStatus,
  TaxSummary,
} from "@audita-reforma/core";
import { NoticeBlocks } from "./FindingList";

interface TaxCardProps {
  readonly summary: TaxSummary;
  /** A NFS-e não tem itens. */
  readonly hasItems: boolean;
  /** Avisos só deste tributo, sem ligação com uma causa. */
  readonly notices: readonly AuditNotice[];
  /** Soma das diferenças acima da tolerância, já apontadas nos achados; null quando não se sabe. */
  readonly reportedDifferenceCents: bigint | null;
  /** Há divergência que atinge este tributo; o detalhe fica na lista de causas. */
  readonly hasError: boolean;
  /** Há achado de aviso que atinge este tributo; o detalhe também fica na lista de causas. */
  readonly hasWarning: boolean;
  /** Há aviso da nota inteira que atinge este tributo. */
  readonly hasDocumentWarning: boolean;
  /** Há parte não conferida da nota inteira que atinge este tributo. */
  readonly hasDocumentUnchecked: boolean;
}

const STATUS: Record<
  TaxStatus,
  { readonly symbol: string; readonly label: string; readonly tone: string }
> = {
  conforme: { symbol: "✓", label: "Conforme", tone: "ok" },
  aviso: { symbol: "i", label: "Com aviso", tone: "nao_conferido" },
  divergencia: { symbol: "!", label: "Com divergência", tone: "divergencias" },
  divergencia_parcial: {
    symbol: "!",
    label: "Com divergência, não conferido em parte",
    tone: "divergencias",
  },
  nao_conferido_parcial: { symbol: "i", label: "Não conferido em parte", tone: "nao_conferido" },
  nao_conferido: { symbol: "i", label: "Não conferido", tone: "nao_conferido" },
};

const PHRASES = {
  IBS: { inTax: "no IBS", theTax: "o IBS" },
  CBS: { inTax: "na CBS", theTax: "a CBS" },
} as const;

function formatRates({ values, distinctCount }: TaxRateSummary, label: string | null): string {
  const percents = values.map(formatRateScale4Percent);
  const prefix = label !== null ? `${label} ` : "";
  if (distinctCount === 1) {
    return `${prefix}${percents[0]}`;
  }
  const varies = `${prefix}${label !== null ? "varia" : "Varia"} entre os itens`;
  return distinctCount > values.length
    ? `${varies} (${distinctCount} alíquotas)`
    : `${varies}: ${percents.slice(0, -1).join(", ")} e ${percents.at(-1)}`;
}

function describeRecalculated(summary: TaxSummary): string {
  const { recalculatedCents, itemCount, recalculatedItemCount } = summary;
  if (recalculatedCents !== null) {
    return formatBigIntCentsBrl(recalculatedCents);
  }
  return recalculatedItemCount === 0
    ? "Não recalculado"
    : `Não recalculado em ${itemCount - recalculatedItemCount} de ${itemCount} itens`;
}

/** Explica os centavos que separam os dois valores e não geram achado. */
function describeTolerance(
  summary: TaxSummary,
  reportedDifferenceCents: bigint | null,
  hasItems: boolean,
): string | null {
  const { declaredCents, recalculatedCents } = summary;
  if (
    recalculatedCents === null ||
    reportedDifferenceCents === null ||
    declaredCents - recalculatedCents === reportedDifferenceCents
  ) {
    return null;
  }
  const tolerance = `da tolerância de R$ 0,01${hasItems ? " por item" : ""}.`;
  return reportedDifferenceCents === 0n
    ? `Diferença dentro ${tolerance}`
    : `Parte da diferença está dentro ${tolerance}`;
}

function TaxValues({ summary }: { readonly summary: TaxSummary }) {
  const { rates, baseCents, baseReductionCents, deferralCents, declaredCents } = summary;
  const effectiveRates = rates.flatMap(({ label, nominal, effective }) =>
    rates.some((rate) => rate.effective !== null)
      ? [formatRates(effective ?? nominal, label)]
      : [],
  );
  const rows: readonly { readonly label: string; readonly lines: readonly string[] }[] = [
    { label: "Base (informada)", lines: [formatBigIntCentsBrl(baseCents)] },
    ...(baseReductionCents > 0n
      ? [
          {
            label: "Redução da base (informada)",
            lines: [formatBigIntCentsBrl(baseReductionCents)],
          },
        ]
      : []),
    { label: "Alíquota", lines: rates.map(({ label, nominal }) => formatRates(nominal, label)) },
    ...(effectiveRates.length > 0
      ? [{ label: "Alíquota efetiva (com redução)", lines: effectiveRates }]
      : []),
    ...(deferralCents > 0n
      ? [{ label: "Valor diferido", lines: [formatBigIntCentsBrl(deferralCents)] }]
      : []),
    { label: "Valor destacado", lines: [formatBigIntCentsBrl(declaredCents)] },
    { label: "Valor recalculado", lines: [describeRecalculated(summary)] },
  ];

  return (
    <dl className="tax-card__values">
      {rows.map(({ label, lines }) => (
        <div key={label}>
          <dt>{label}</dt>
          {lines.map((line) => (
            <dd key={line}>{line}</dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

/** Situação, valores e avisos de um tributo na nota. As divergências ficam na lista de causas. */
export function TaxCard({
  summary,
  hasItems,
  notices,
  reportedDifferenceCents,
  hasError,
  hasWarning,
  hasDocumentWarning,
  hasDocumentUnchecked,
}: TaxCardProps) {
  const { tax, status, itemCount } = summary;
  const { symbol, label, tone } = STATUS[status];
  const phrases = PHRASES[tax];
  const tolerance = describeTolerance(summary, reportedDifferenceCents, hasItems);

  return (
    <section className="tax-card" aria-label={`${tax}: ${label}`}>
      <div className="tax-card__head">
        <h3 className="tax-card__title">{tax}</h3>
        <span className={`status-badge tax-card__status status-badge--${tone}`}>
          <span aria-hidden="true">{symbol}</span> {label}
        </span>
      </div>

      {itemCount > 0 ? (
        <TaxValues summary={summary} />
      ) : (
        <p className="tax-card__note">
          A nota não traz {hasItems ? tax : `valores de ${tax}`} no grupo{" "}
          <code>{hasItems ? "gIBSCBS" : "IBSCBS"}</code>.
        </p>
      )}
      {tolerance !== null && <p className="tax-card__note">{tolerance}</p>}
      {status === "conforme" && (
        <p className="tax-card__note">Nenhuma divergência {phrases.inTax}.</p>
      )}
      {hasError && (
        <p className="tax-card__note">
          Há divergência que atinge {phrases.theTax}: veja as causas acima.
        </p>
      )}
      {hasWarning && (
        <p className="tax-card__note">
          Há aviso que atinge {phrases.theTax}: veja as causas acima.
        </p>
      )}
      {hasDocumentWarning && (
        <p className="tax-card__note">
          Há aviso da nota inteira que atinge {phrases.theTax}: veja abaixo.
        </p>
      )}
      {hasDocumentUnchecked && (
        <p className="tax-card__note">
          Há parte não conferida da nota inteira que atinge {phrases.theTax}: veja abaixo.
        </p>
      )}

      <NoticeBlocks notices={notices} place="card" />
    </section>
  );
}
