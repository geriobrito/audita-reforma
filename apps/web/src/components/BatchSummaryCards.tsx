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
  const differences = [
    {
      label: "Diferença líquida do IBS",
      value: formatBigIntCentsBrl(summary.totalIbsDifferenceCents, { showPositiveSign: true }),
    },
    {
      label: "Diferença líquida da CBS",
      value: formatBigIntCentsBrl(summary.totalCbsDifferenceCents, { showPositiveSign: true }),
    },
    {
      label: "Diferença absoluta do IBS",
      value: formatBigIntCentsBrl(summary.totalIbsAbsoluteDifferenceCents),
    },
    {
      label: "Diferença absoluta da CBS",
      value: formatBigIntCentsBrl(summary.totalCbsAbsoluteDifferenceCents),
    },
  ];

  return (
    <section className="card" aria-labelledby="summary-heading">
      <div className="section-header">
        <div>
          <h2 id="summary-heading" className="section-title">
            Resumo do lote
          </h2>
          <p className="section-subtitle">
            Regras aplicadas: CR001 a CR006 (LC 214/2025 com redação da LC 227/2026 e NT 2025.002 v1.61).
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

      <div className="metrics-grid">
        <div className="metric-box">
          <span className="metric-box__label">Total de notas</span>
          <strong className="metric-box__value">{summary.totalInvoices}</strong>
        </div>
        <div className="metric-box metric-box--ok">
          <span className="metric-box__label">✓ OK</span>
          <strong className="metric-box__value">{summary.okCount}</strong>
        </div>
        <div className="metric-box metric-box--divergencias">
          <span className="metric-box__label">! Com divergências</span>
          <strong className="metric-box__value">{summary.divergentCount}</strong>
        </div>
        <div className="metric-box metric-box--nao-conferido">
          <span className="metric-box__label">i Não conferidas</span>
          <strong className="metric-box__value">{summary.notCheckedCount}</strong>
        </div>
        <div className="metric-box metric-box--erro">
          <span className="metric-box__label">× Erros</span>
          <strong className="metric-box__value">{summary.errorCount}</strong>
        </div>
        <div className="metric-box">
          <span className="metric-box__label">Repetidas</span>
          <strong className="metric-box__value">{summary.duplicateCount}</strong>
        </div>
      </div>

      {summary.omittedOccurrences > 0 && (
        <p className="omission-note">
          <strong>Atenção:</strong>{" "}
          {describeBatchOmission(summary.omittedOccurrences, report.occurrenceLimit)}
        </p>
      )}

      <div className="tax-diff-bar">
        {differences.map(({ label, value }) => (
          <div key={label} className="tax-diff-item">
            <span className="tax-diff-item__label">{label}</span>
            <strong className="tax-diff-item__value">{value}</strong>
          </div>
        ))}
      </div>
      <p className="tax-diff-footnote">
        Diferença = valor da nota − valor recalculado, somando os itens (<code>CR004</code> e{" "}
        <code>CR005</code>), sem os totalizadores (<code>CR006</code>). Na líquida, diferenças a
        mais e a menos se compensam; na absoluta, não. Nota com chave de acesso repetida entra uma
        única vez.
      </p>
    </section>
  );
}
