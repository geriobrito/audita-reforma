import { Fragment, useState } from "react";
import {
  formatIssuedAtPtBr,
  formatStatusLabel,
  formatTaxId,
} from "@audita-reforma/core";
import type { BatchAuditReport, BatchInvoiceReport, InvoiceAuditStatus } from "@audita-reforma/core";
import { filterInvoicesByStatus } from "../web-batch";
import type { StatusFilter } from "../web-batch";
import { InvoiceDetailPanel } from "./InvoiceDetailPanel";

interface InvoiceTableProps {
  readonly report: BatchAuditReport;
}

const STATUS_SYMBOL: Record<InvoiceAuditStatus, string> = {
  ok: "✓",
  divergencias: "!",
  nao_conferido: "i",
  erro: "×",
};

function summarizeInvoiceOccurrences(invoice: BatchInvoiceReport): string {
  if (invoice.error) {
    return `Erro ${invoice.error.code}`;
  }
  const parts: string[] = [];
  if (invoice.findingsCount > 0) {
    parts.push(
      `${invoice.findingsCount} ${invoice.findingsCount === 1 ? "divergência" : "divergências"}`,
    );
  }
  if (invoice.noticesCount > 0) {
    parts.push(
      `${invoice.noticesCount} ${invoice.noticesCount === 1 ? "aviso" : "avisos"} NOT_CHECKED`,
    );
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
          <table className="results-table">
            <thead>
              <tr>
                <th scope="col">Resultado</th>
                <th scope="col">Arquivo</th>
                <th scope="col">Chave de acesso</th>
                <th scope="col">Emitente</th>
                <th scope="col">Emissão</th>
                <th scope="col">Ocorrências</th>
                <th scope="col">Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {visibleInvoices.map((invoice, idx) => {
                const rowKey = `${invoice.displayPath}-${idx}`;
                const detailId = `invoice-detail-${idx}`;
                const isExpanded = expandedKeys.has(rowKey);
                const issuerDoc = formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType);

                return (
                  <Fragment key={rowKey}>
                    <tr className={`results-row${isExpanded ? " results-row--expanded" : ""}`}>
                      <td>
                        <span className={`status-badge status-badge--${invoice.status}`}>
                          <span aria-hidden="true">{STATUS_SYMBOL[invoice.status]}</span>{" "}
                          {formatStatusLabel(invoice.status)}
                        </span>
                        {invoice.duplicateOf !== null && (
                          <span className="repeated-tag">nota repetida</span>
                        )}
                      </td>
                      <td className="file-cell">{invoice.displayPath}</td>
                      <td className="mono-cell key-cell">{invoice.accessKey ?? "-"}</td>
                      <td className="issuer-cell">
                        {issuerDoc !== "-" || invoice.issuerName ? (
                          <>
                            <span className="mono-inline">{issuerDoc}</span>
                            {invoice.issuerName && (
                              <span className="issuer-name">{invoice.issuerName}</span>
                            )}
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="tabular-cell">{formatIssuedAtPtBr(invoice.issuedAt)}</td>
                      <td>{summarizeInvoiceOccurrences(invoice)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--table"
                          aria-expanded={isExpanded}
                          aria-controls={detailId}
                          onClick={() => toggleRow(rowKey)}
                        >
                          {isExpanded ? "Ocultar" : "Ver detalhes"}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr id={detailId} className="detail-row">
                        <td colSpan={7}>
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
