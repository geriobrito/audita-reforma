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
          Nenhuma divergência encontrada nas regras CR001 a CR006 para esta NF-e.
        </p>
      )}

      {invoice.findings.length > 0 && (
        <div className="detail-block">
          <h3 className="detail-panel__title">
            Divergências encontradas ({invoice.findingsCount})
          </h3>
          <div className="table-scroll">
            <table className="subtable">
              <thead>
                <tr>
                  <th scope="col">Regra</th>
                  <th scope="col">Item</th>
                  <th scope="col">Campo</th>
                  <th scope="col">Esperado</th>
                  <th scope="col">Encontrado</th>
                  <th scope="col">Diferença</th>
                  <th scope="col">Fundamentação</th>
                </tr>
              </thead>
              <tbody>
                {invoice.findings.map((finding, index) => (
                  <tr key={`${finding.ruleCode}-${finding.field}-${finding.itemNumber ?? "tot"}-${index}`}>
                    <td>
                      <span className="code-pill code-pill--error">{finding.ruleCode}</span>
                      <span className="severity-tag">
                        {finding.severity === "error" ? "erro" : "alerta"}
                      </span>
                    </td>
                    <td className="mono-cell">
                      {finding.itemNumber !== null ? `Item ${finding.itemNumber}` : "Total"}
                    </td>
                    <td className="mono-cell">{finding.field}</td>
                    <td className="tabular-cell">{finding.expected ?? "-"}</td>
                    <td className="tabular-cell">{finding.found ?? "-"}</td>
                    <td className="tabular-cell">
                      {finding.differenceCents !== undefined
                        ? formatBigIntCentsBrl(finding.differenceCents, { showPositiveSign: true })
                        : "-"}
                    </td>
                    <td className="basis-cell">
                      <p className="finding-message">{finding.message}</p>
                      <p className="finding-basis">{formatLegalBasisSummary(finding.legalBasis)}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
                <span className="code-pill code-pill--notice">{notice.code}</span>{" "}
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
