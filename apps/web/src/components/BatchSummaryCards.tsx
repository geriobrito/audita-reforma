import { formatBigIntCentsBrl } from "@audita-reforma/core";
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
      </div>

      <div className="tax-diff-bar">
        <div className="tax-diff-item">
          <span className="tax-diff-item__label">Soma diferenças IBS (itens — CR005/vIBS)</span>
          <strong className="tax-diff-item__value">
            {formatBigIntCentsBrl(summary.totalIbsDifferenceCents, { showPositiveSign: true })}
          </strong>
        </div>
        <div className="tax-diff-item">
          <span className="tax-diff-item__label">Soma diferenças CBS (itens — CR004/vCBS)</span>
          <strong className="tax-diff-item__value">
            {formatBigIntCentsBrl(summary.totalCbsDifferenceCents, { showPositiveSign: true })}
          </strong>
        </div>
      </div>
      <p className="tax-diff-footnote">
        Diferença líquida (encontrado − esperado) apurada apenas sobre os achados monetários de item
        (<code>CR004/vCBS</code> e <code>CR005/vIBS</code>), sem dupla contagem com totalizadores (<code>CR006</code>).
      </p>
    </section>
  );
}
