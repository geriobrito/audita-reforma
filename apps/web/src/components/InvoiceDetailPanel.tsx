import {
  describeDuplicateInvoice,
  describeInvoiceOmission,
  formatBigIntCentsBrl,
  formatLegalBasisSummary,
} from "@audita-reforma/core";
import type { BatchInvoiceReport } from "@audita-reforma/core";

interface InvoiceDetailPanelProps {
  readonly invoice: BatchInvoiceReport;
  readonly occurrenceLimit: number;
}

export function InvoiceDetailPanel({ invoice, occurrenceLimit }: InvoiceDetailPanelProps) {
  if (invoice.error) {
    return (
      <div className="detail-panel detail-panel--error">
        <h3 className="detail-panel__title">Erro de leitura ou segurança</h3>
        <p className="detail-panel__error-line">
          <span className="code-pill">{invoice.error.code}</span> {invoice.error.message}
        </p>
      </div>
    );
  }

  return (
    <div className="detail-panel">
      {invoice.duplicateOf !== null && (
        <p className="omission-note">{describeDuplicateInvoice(invoice.duplicateOf)}</p>
      )}

      {invoice.findingsCount === 0 && invoice.noticesCount === 0 && (
        <p className="detail-panel__ok-text">
          Nenhuma divergência encontrada nas regras CR001 a CR007 para esta NF-e.
        </p>
      )}

      {invoice.findings.length > 0 && (
        <div className="detail-block">
          <h3 className="detail-panel__title">
            Divergências encontradas ({invoice.findingsCount})
          </h3>
          <ul className="finding-list">
            {invoice.findings.map((finding, index) => (
              <li
                key={`${finding.ruleCode}-${finding.field}-${finding.itemNumber ?? "tot"}-${index}`}
                className="finding"
              >
                <p className="finding__head">
                  <span className="code-pill code-pill--error">{finding.ruleCode}</span>
                  <span className="finding__item">
                    {finding.itemNumber !== null ? `Item ${finding.itemNumber}` : "Total"}
                  </span>
                  <code className="finding__field">{finding.field}</code>
                  <span className="severity-tag">
                    {finding.severity === "error" ? "erro" : "alerta"}
                  </span>
                </p>
                <dl className="finding__values">
                  <div>
                    <dt>Esperado</dt>
                    <dd>{finding.expected ?? "-"}</dd>
                  </div>
                  <div>
                    <dt>Encontrado</dt>
                    <dd>{finding.found ?? "-"}</dd>
                  </div>
                  <div>
                    <dt>Diferença</dt>
                    <dd>
                      {finding.differenceCents !== undefined
                        ? formatBigIntCentsBrl(finding.differenceCents, { showPositiveSign: true })
                        : "-"}
                    </dd>
                  </div>
                </dl>
                <p className="finding-message">{finding.message}</p>
                <p className="finding-basis">
                  <strong>Fundamentação:</strong> {formatLegalBasisSummary(finding.legalBasis)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {invoice.notices.length > 0 && (
        <div className="detail-block detail-block--notices">
          <h3 className="detail-panel__title detail-panel__title--notice">
            Avisos — não conferido automaticamente ({invoice.noticesCount})
          </h3>
          <p className="detail-panel__notice-hint">
            Avisos <code>NOT_CHECKED</code> indicam grupos especiais ainda fora do recálculo automático
            desta versão, ou grupos ausentes cuja exigência não pôde ser confirmada, e{" "}
            <strong>não</strong> são contabilizados como divergências.
          </p>
          <ul className="notice-list">
            {invoice.notices.map((notice, index) => (
              <li key={`${notice.code}-${notice.group}-${notice.itemNumber ?? "doc"}-${index}`}>
                <strong>
                  {notice.itemNumber !== null ? `Item ${notice.itemNumber}` : "Documento"} (
                  <code>{notice.group}</code>):
                </strong>{" "}
                {notice.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {invoice.omittedOccurrences > 0 && (
        <p className="omission-note">
          <strong>Atenção:</strong>{" "}
          {describeInvoiceOmission(invoice.omittedOccurrences, occurrenceLimit)}
        </p>
      )}
    </div>
  );
}
