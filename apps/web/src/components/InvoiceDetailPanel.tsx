import {
  ACTION_GUIDANCE,
  describeDuplicateInvoice,
  describeInvoiceOmission,
  formatIssuedAtPtBr,
  getFindingScope,
  getNoticeScope,
  groupByCause,
  isOtherDocumentError,
  sumItemTaxDifferences,
} from "@audita-reforma/core";
import type {
  AuditFinding,
  BatchInvoiceReport,
  OccurrenceScope,
  TaxName,
} from "@audita-reforma/core";
import { CauseList } from "./CauseList";
import { NoticeList } from "./FindingList";
import { InvoiceStatusHeader } from "./InvoiceStatusHeader";
import { TaxCard } from "./TaxCard";

interface InvoiceDetailPanelProps {
  readonly invoice: BatchInvoiceReport;
  readonly occurrenceLimit: number;
}

/** Aviso do cálculo de um tributo só: aparece no cartão dele. */
function belongsToCard({ tax, isDocumentWide }: OccurrenceScope, target: TaxName): boolean {
  return !isDocumentWide && tax === target;
}

function reaches({ tax }: OccurrenceScope, target: TaxName): boolean {
  return tax === null || tax === target;
}

export function InvoiceDetailPanel({ invoice, occurrenceLimit }: InvoiceDetailPanelProps) {
  if (invoice.error && isOtherDocumentError(invoice.error.code)) {
    return (
      <div className="detail-panel">
        <InvoiceStatusHeader invoice={invoice} />
      </div>
    );
  }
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

  const { findings, notices, taxes } = invoice;
  const isNfse = invoice.documentType === "NFS-e";
  // O aviso ligado a uma causa aparece nela; os outros, no cartão do tributo ou na nota inteira.
  const { causes, otherNotices } = groupByCause(invoice);
  const documentNotices = otherNotices.filter((notice) => getNoticeScope(notice).isDocumentWide);
  const hasFinding = (severity: AuditFinding["severity"], tax: TaxName) =>
    findings.some((item) => item.severity === severity && reaches(getFindingScope(item), tax));
  // O valor que é só aviso fica fora do impacto, mas a diferença dele também já foi apontada. Com
  // ocorrências omitidas, pode faltar um desses avisos, e a diferença não se explica.
  const warned = sumItemTaxDifferences(findings, "warning");
  const isDifferenceKnown = invoice.omittedOccurrences === 0 || !invoice.warningsCount;
  const getReportedDifference = (tax: TaxName): bigint | null => {
    if (!isDifferenceKnown) {
      return null;
    }
    return tax === "IBS"
      ? invoice.ibsDifferenceCents + warned.ibsDifferenceCents
      : invoice.cbsDifferenceCents + warned.cbsDifferenceCents;
  };

  return (
    <div className="detail-panel">
      <InvoiceStatusHeader invoice={invoice} />

      {isNfse && (
        <p className="detail-panel__notice-hint">
          NFS-e nacional, competência {formatIssuedAtPtBr(invoice.competenceDate)}
        </p>
      )}
      {invoice.duplicateOf !== null && (
        <p className="omission-note">{describeDuplicateInvoice(invoice.duplicateOf)}</p>
      )}

      {causes.length > 0 && <CauseList causes={causes} invoice={invoice} />}

      <div className="tax-cards">
        {taxes.map((summary) => (
          <TaxCard
            key={summary.tax}
            summary={summary}
            hasItems={!isNfse}
            notices={otherNotices.filter((item) => belongsToCard(getNoticeScope(item), summary.tax))}
            reportedDifferenceCents={getReportedDifference(summary.tax)}
            hasError={hasFinding("error", summary.tax)}
            hasWarning={hasFinding("warning", summary.tax)}
            hasDocumentNotice={documentNotices.some((item) =>
              reaches(getNoticeScope(item), summary.tax),
            )}
          />
        ))}
      </div>
      {taxes.some(({ itemCount }) => itemCount > 0) && (
        <p className="tax-cards__footnote">
          {isNfse ? "" : "Os valores somam os itens da nota. "}O recálculo usa a base e a alíquota informadas na nota e
          a redução de alíquota da tabela oficial.
        </p>
      )}

      {documentNotices.length > 0 && (
        <div className="detail-block detail-block--notices">
          <h3 className="detail-panel__title detail-panel__title--notice">
            Avisos da nota inteira — não conferido ({documentNotices.length})
          </h3>
          <p className="detail-panel__notice-hint">
            Avisos <code>NOT_CHECKED</code> indicam o que esta versão não conseguiu conferir: grupos
            especiais fora do recálculo, grupos ausentes cuja exigência não pôde ser confirmada ou
            valores sem fonte oficial para comparar. Eles <strong>não</strong> são contabilizados como
            divergências.
          </p>
          <NoticeList notices={documentNotices} />
        </div>
      )}

      {findings.length + notices.length > 0 && (
        <p className="action-guidance">{ACTION_GUIDANCE}</p>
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
