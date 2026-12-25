import { describeCauseImpact } from "@audita-reforma/core";
import type { BatchInvoiceReport, FindingCause } from "@audita-reforma/core";
import { FindingList, NoticeList } from "./FindingList";

interface CauseListProps {
  readonly causes: readonly FindingCause[];
  readonly invoice: Pick<
    BatchInvoiceReport,
    "documentType" | "findingsCount" | "omittedOccurrences"
  >;
}

function describePlace(
  itemNumber: number | null,
  documentType: BatchInvoiceReport["documentType"],
): string {
  if (itemNumber !== null) {
    return `Item ${itemNumber}`;
  }
  return documentType === "NFS-e" ? "NFS-e" : "Total da nota";
}

function describeCount(
  causeCount: number,
  { findingsCount, omittedOccurrences }: CauseListProps["invoice"],
): string {
  const findings = `${findingsCount} ${findingsCount === 1 ? "divergência" : "divergências"}`;
  // Com o detalhe cortado, o número de causas da nota inteira não é conhecido.
  return omittedOccurrences > 0
    ? `${findings}.`
    : `${findings} em ${causeCount} ${causeCount === 1 ? "causa" : "causas"}.`;
}

/** Divergências da nota: cada causa reúne todos os campos que o mesmo problema atinge. */
export function CauseList({ causes, invoice }: CauseListProps) {
  return (
    <div className="detail-block">
      <h3 className="detail-panel__title">Divergências por causa</h3>
      <p className="detail-panel__notice-hint">{describeCount(causes.length, invoice)}</p>
      <ol className="cause-list">
        {causes.map((cause) => (
          <li key={cause.number} className="cause">
            <div className="cause__head">
              <h4 className="cause__title">
                Causa {cause.number}
                {cause.title !== null && `: ${cause.title}`}
              </h4>
              <span className="cause__place">
                {describePlace(cause.itemNumber, invoice.documentType)}
              </span>
              <span className="severity-tag">{cause.severity === "error" ? "erro" : "alerta"}</span>
            </div>
            <p className="cause__impact">
              {describeCauseImpact(cause, invoice.omittedOccurrences)}
            </p>
            <FindingList findings={cause.findings} />
            {cause.notices.length > 0 && (
              <div className="detail-block--notices cause__notices">
                <h5 className="tax-card__subtitle detail-panel__title--notice">
                  Não conferido ({cause.notices.length})
                </h5>
                <NoticeList notices={cause.notices} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
