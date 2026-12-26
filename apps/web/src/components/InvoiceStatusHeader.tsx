import type { BatchInvoiceReport } from "@audita-reforma/core";
import { STATUS_SYMBOL, describeInvoiceStatus, getStatusTitle } from "../invoice-status";

/** Situação geral da nota, no topo do detalhe: símbolo, título e uma frase. */
export function InvoiceStatusHeader({ invoice }: { readonly invoice: BatchInvoiceReport }) {
  const { status } = invoice;
  return (
    <div className={`invoice-status invoice-status--${status}`}>
      <span className="invoice-status__symbol" aria-hidden="true">
        {STATUS_SYMBOL[status]}
      </span>
      <div>
        <h3 className="invoice-status__title">{getStatusTitle(invoice)}</h3>
        <p className="invoice-status__text">{describeInvoiceStatus(invoice)}</p>
      </div>
    </div>
  );
}
