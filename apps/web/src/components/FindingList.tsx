import {
  describeFindingComparison,
  describeRejection,
  formatLegalBasisSummary,
} from "@audita-reforma/core";
import type { AuditFinding, AuditNotice } from "@audita-reforma/core";
import { LegalText } from "./LegalText";

function ActionLine({ action }: { readonly action: string }) {
  return (
    <p className="action-line">
      <strong>O que fazer:</strong> {action}
    </p>
  );
}

/** Esperado, encontrado e diferença de um campo. */
function FindingValues({ finding }: { readonly finding: AuditFinding }) {
  const { expectedLabel, expected, found, difference } = describeFindingComparison(finding);
  const rows = [
    [expectedLabel, expected],
    ["Encontrado", found],
    ["Diferença", difference],
  ] as const;
  return (
    <dl className="finding__values">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Campos de uma causa. O item e a gravidade ficam no título dela. */
export function FindingList({ findings }: { readonly findings: readonly AuditFinding[] }) {
  return (
    <ul className="finding-list">
      {findings.map((finding, index) => (
        <li
          key={`${finding.ruleCode}-${finding.field}-${finding.itemNumber ?? "tot"}-${index}`}
          className="finding"
        >
          <p className="finding__head">
            <span className={`code-pill code-pill--${finding.severity}`}>{finding.ruleCode}</span>
            <code className="finding__field">{finding.field}</code>
          </p>
          <FindingValues finding={finding} />
          <p className="finding-message">{finding.message}</p>
          {finding.rejection && (
            <p className="finding-rejection">
              <strong>Rejeição prevista:</strong> {describeRejection(finding.rejection)}
            </p>
          )}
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
