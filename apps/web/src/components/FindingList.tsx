import { formatBigIntCentsBrl, formatLegalBasisSummary } from "@audita-reforma/core";
import type { AuditFinding, AuditNotice } from "@audita-reforma/core";
import { LegalText } from "./LegalText";

function ActionLine({ action }: { readonly action: string }) {
  return (
    <p className="action-line">
      <strong>O que fazer:</strong> {action}
    </p>
  );
}

/** Onde está o achado sem número de item: nos totais da NF-e ou na NFS-e, que não tem itens. */
function describeWholeDocument({ ruleCode }: AuditFinding): string {
  return ruleCode.startsWith("CR1") ? "NFS-e" : "Total";
}

export function FindingList({ findings }: { readonly findings: readonly AuditFinding[] }) {
  return (
    <ul className="finding-list">
      {findings.map((finding, index) => (
        <li
          key={`${finding.ruleCode}-${finding.field}-${finding.itemNumber ?? "tot"}-${index}`}
          className="finding"
        >
          <p className="finding__head">
            <span className="code-pill code-pill--error">{finding.ruleCode}</span>
            <span className="finding__item">
              {finding.itemNumber !== null
                ? `Item ${finding.itemNumber}`
                : describeWholeDocument(finding)}
            </span>
            <code className="finding__field">{finding.field}</code>
            <span className="severity-tag">{finding.severity === "error" ? "erro" : "alerta"}</span>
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
          <ActionLine action={finding.action} />
          <p className="finding-basis">
            <strong>Fundamentação:</strong>{" "}
            <LegalText text={formatLegalBasisSummary(finding.legalBasis)} />
          </p>
        </li>
      ))}
    </ul>
  );
}

export function NoticeList({ notices }: { readonly notices: readonly AuditNotice[] }) {
  return (
    <ul className="notice-list">
      {notices.map((notice, index) => (
        <li key={`${notice.code}-${notice.group}-${notice.itemNumber ?? "doc"}-${index}`}>
          <strong>
            {notice.itemNumber !== null ? `Item ${notice.itemNumber}` : "Documento"} (
            <code>{notice.group}</code>):
          </strong>{" "}
          <LegalText text={notice.message} />
          <ActionLine action={notice.action} />
        </li>
      ))}
    </ul>
  );
}
