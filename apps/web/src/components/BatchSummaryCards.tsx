import { describeBatchOmission, formatBigIntCentsBrl } from "@audita-reforma/core";
import type { BatchAuditReport } from "@audita-reforma/core";

interface BatchSummaryCardsProps {
  readonly report: BatchAuditReport;
  readonly onExportCsv: () => void;
  readonly onExportJson: () => void;
  readonly onClear: () => void;
}

export function BatchSummaryCards({
  report,
  onExportCsv,
  onExportJson,
  onClear,
}: BatchSummaryCardsProps) {
  const { summary } = report;
  const statuses = [
    { id: "ok", symbol: "✓", label: "OK", count: summary.okCount },
    { id: "divergencias", symbol: "!", label: "Com divergências", count: summary.divergentCount },
    { id: "nao-conferido", symbol: "i", label: "Não conferidas", count: summary.notCheckedCount },
    { id: "erro", symbol: "×", label: "Erros", count: summary.errorCount },
  ] as const;
  const segments = statuses.map(({ id, count }, index) => ({
    id,
    count,
    start: statuses.slice(0, index).reduce((sum, status) => sum + status.count, 0),
  }));
  const differences = [
    {
      label: "Diferença líquida do IBS",
      value: formatBigIntCentsBrl(summary.totalIbsDifferenceCents, { showPositiveSign: true }),
    },
    {
      label: "Diferença absoluta do IBS",
      value: formatBigIntCentsBrl(summary.totalIbsAbsoluteDifferenceCents),
      isAbsolute: true,
    },
    {
      label: "Diferença líquida da CBS",
      value: formatBigIntCentsBrl(summary.totalCbsDifferenceCents, { showPositiveSign: true }),
    },
    {
      label: "Diferença absoluta da CBS",
      value: formatBigIntCentsBrl(summary.totalCbsAbsoluteDifferenceCents),
      isAbsolute: true,
    },
  ];

  return (
    <section className="card" aria-labelledby="summary-heading">
      <div className="section-header">
        <div className="section-header__text">
          <h2 id="summary-heading" className="section-title">
            Resumo do lote
          </h2>
          <p className="section-subtitle">
            Regras aplicadas: CR001 a CR007 (LC 214/2025 com redação da LC 227/2026 e NT 2025.002 v1.61).
          </p>
        </div>
        <div className="action-bar" role="group" aria-label="Ações do relatório">
          <button
            type="button"
            className="btn btn--primary"
            disabled={summary.totalInvoices === 0}
            onClick={onExportCsv}
          >
            Exportar CSV (Excel)
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={summary.totalInvoices === 0}
            onClick={onExportJson}
          >
            Exportar JSON
          </button>
          <button type="button" className="btn btn--ghost" onClick={onClear}>
            Limpar lote
          </button>
        </div>
      </div>

      <div className="batch-overview">
        <div className="batch-total">
          <span className="batch-total__label">Total de notas</span>
          <strong className="batch-total__value">{summary.totalInvoices}</strong>
          <span className="batch-total__repeated">
            <span>Repetidas</span>
            <strong>{summary.duplicateCount}</strong>
          </span>
        </div>

        <div className="batch-statuses">
          <svg
            className="status-bar"
            viewBox={`0 0 ${Math.max(summary.totalInvoices, 1)} 1`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {segments.map(({ id, count, start }) => (
              <rect
                key={id}
                className={`status-bar__part--${id}`}
                x={start}
                y="0"
                width={count}
                height="1"
              />
            ))}
          </svg>
          <div className="metrics-grid">
            {statuses.map(({ id, symbol, label, count }) => (
              <div
                key={id}
                className={`metric-box metric-box--${id}${count === 0 ? " metric-box--zero" : ""}`}
              >
                <span className="metric-box__label">
                  <span className="metric-box__symbol" aria-hidden="true">
                    {symbol}
                  </span>
                  {label}
                </span>
                <strong className="metric-box__value">{count}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      {summary.omittedOccurrences > 0 && (
        <p className="omission-note">
          <strong>Atenção:</strong>{" "}
          {describeBatchOmission(summary.omittedOccurrences, report.occurrenceLimit)}
        </p>
      )}

      <div className="tax-diff-bar">
        {differences.map(({ label, value, isAbsolute }) => (
          <div
            key={label}
            className={`tax-diff-item${isAbsolute ? " tax-diff-item--absolute" : ""}`}
          >
            <span className="tax-diff-item__label">{label}</span>
            <strong className="tax-diff-item__value">{value}</strong>
          </div>
        ))}
      </div>
      <p className="tax-diff-footnote">
        Diferença = valor da nota − valor recalculado, somando os itens (<code>CR004</code> e{" "}
        <code>CR005</code>), sem os totalizadores (<code>CR006</code>) nem a alíquota nominal (
        <code>CR007</code>). Na líquida, diferenças a mais e a menos se compensam; na absoluta, não.
        Nota com chave de acesso repetida entra uma única vez.
      </p>
    </section>
  );
}
