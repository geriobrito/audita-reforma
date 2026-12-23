import { Fragment, useState } from "react";
import {
  formatIssuedAtPtBr,
  formatStatusLabel,
  formatTaxId,
  isOtherDocumentError,
} from "@audita-reforma/core";
import type { BatchAuditReport, BatchInvoiceReport } from "@audita-reforma/core";
import { STATUS_SYMBOL } from "../invoice-status";
import { filterInvoicesByStatus } from "../web-batch";
import type { StatusFilter } from "../web-batch";
import { InvoiceDetailPanel } from "./InvoiceDetailPanel";

interface InvoiceTableProps {
  readonly report: BatchAuditReport;
}

function summarizeInvoiceOccurrences(invoice: BatchInvoiceReport): string {
  if (invoice.error) {
    return isOtherDocumentError(invoice.error.code)
      ? "Não é NF-e nem NFS-e nacional"
      : `Erro ${invoice.error.code}`;
  }
  const parts: string[] = [];
  if (invoice.findingsCount > 0) {
    parts.push(
      `${invoice.findingsCount} ${invoice.findingsCount === 1 ? "divergência" : "divergências"}`,
    );
  }
  if (invoice.noticesCount > 0) {
    parts.push(`${invoice.noticesCount} ${invoice.noticesCount === 1 ? "aviso" : "avisos"}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "Sem divergências";
}

export function InvoiceTable({ report }: InvoiceTableProps) {
  const [filter, setFilter] = useState<StatusFilter>("todos");
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(() => new Set());

  const { summary, invoices } = report;
  const visibleInvoices = filterInvoicesByStatus(invoices, filter);

  const toggleRow = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const filterButtons: readonly { readonly id: StatusFilter; readonly label: string; readonly count: number }[] = [
    { id: "todos", label: "Todas", count: summary.totalInvoices },
    { id: "divergencias", label: "! Divergências", count: summary.divergentCount },
    { id: "nao_conferido", label: "i Não conferidas", count: summary.notCheckedCount },
    { id: "erro", label: "× Erros", count: summary.errorCount },
    { id: "ok", label: "✓ OK", count: summary.okCount },
  ];

  return (
    <section className="card" aria-labelledby="results-heading">
      <div className="section-header">
        <h2 id="results-heading" className="section-title">
          Resultados por nota
        </h2>
        <div className="filter-bar" role="group" aria-label="Filtrar notas por resultado">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              className={`filter-pill${filter === btn.id ? " filter-pill--active" : ""}`}
              aria-pressed={filter === btn.id}
              onClick={() => setFilter(btn.id)}
            >
              {btn.label} <span className="filter-pill__count">{btn.count}</span>
            </button>
          ))}
        </div>
      </div>

      {invoices.length === 0 ? (
        <p className="empty-state">Nenhum arquivo XML encontrado nos itens selecionados.</p>
      ) : visibleInvoices.length === 0 ? (
        <p className="empty-state">Nenhuma nota corresponde ao filtro selecionado.</p>
      ) : (
        <div className="table-scroll">
          {/* Os papéis explícitos mantêm a tabela para leitores de tela quando ela vira cartões. */}
          <table className="results-table" role="table" aria-labelledby="results-heading">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  Resultado
                </th>
                <th role="columnheader" scope="col">
                  Nota
                </th>
                <th role="columnheader" scope="col">
                  Emitente
                </th>
                <th role="columnheader" scope="col">
                  Emissão
                </th>
                <th role="columnheader" scope="col">
                  Ocorrências
                </th>
                <th role="columnheader" scope="col" className="action-cell">
                  <span className="sr-only">Detalhes</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {visibleInvoices.map((invoice, idx) => {
                const rowKey = `${invoice.displayPath}-${idx}`;
                const detailId = `invoice-detail-${idx}`;
                const isExpanded = expandedKeys.has(rowKey);
                const issuerDoc = formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType);

                return (
                  <Fragment key={rowKey}>
                    <tr
                      role="row"
                      className={`results-row${isExpanded ? " results-row--expanded" : ""}`}
                    >
                      <td role="cell">
                        <span className={`status-badge status-badge--${invoice.status}`}>
                          <span aria-hidden="true">{STATUS_SYMBOL[invoice.status]}</span>{" "}
                          {formatStatusLabel(invoice.status)}
                        </span>
                        {invoice.duplicateOf !== null && (
                          <span className="repeated-tag">nota repetida</span>
                        )}
                      </td>
                      <td role="cell" className="file-cell">
                        {invoice.displayPath}
                        <span className="file-cell__key">
                          {invoice.documentType !== null && `${invoice.documentType} · `}
                          {invoice.accessKey !== null && (
                            <span className="sr-only">Chave de acesso: </span>
                          )}
                          {invoice.accessKey ?? "Sem chave de acesso"}
                        </span>
                      </td>
                      <td role="cell" className="issuer-cell" data-label="Emitente">
                        {issuerDoc !== "-" || invoice.issuerName ? (
                          <>
                            <span className="tabular-cell">{issuerDoc}</span>
                            {invoice.issuerName && (
                              <span className="issuer-name">{invoice.issuerName}</span>
                            )}
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td role="cell" className="tabular-cell" data-label="Emissão">
                        {formatIssuedAtPtBr(invoice.issuedAt)}
                      </td>
                      <td role="cell" data-label="Ocorrências">
                        {summarizeInvoiceOccurrences(invoice)}
                      </td>
                      <td role="cell" className="action-cell">
                        <button
                          type="button"
                          className="btn btn--table"
                          aria-expanded={isExpanded}
                          aria-controls={detailId}
                          onClick={() => toggleRow(rowKey)}
                        >
                          {isExpanded ? "Ocultar" : "Ver detalhes"}
                          <svg
                            className="chevron"
                            viewBox="0 0 16 16"
                            width="14"
                            height="14"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <path d="M4 6l4 4 4-4" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr id={detailId} role="row" className="detail-row">
                        <td role="cell" colSpan={6}>
                          <InvoiceDetailPanel
                            invoice={invoice}
                            occurrenceLimit={report.occurrenceLimit}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
