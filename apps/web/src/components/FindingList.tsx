import {
  describeFindingComparison,
  describeRejection,
  formatLegalBasisSummary,
  getNoticeKind,
} from "@audita-reforma/core";
import type { AuditFinding, AuditNotice, NoticeKind } from "@audita-reforma/core";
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

/** Avisos primeiro; depois, o que não foi conferido. */
const splitNotices = (notices: readonly AuditNotice[]) =>
  (["warning", "unchecked"] as const)
    .map((kind) => ({ kind, items: notices.filter((item) => getNoticeKind(item) === kind) }))
    .filter(({ items }) => items.length > 0);

const NOTICE_TITLES: Readonly<Record<NoticeKind, string>> = {
  warning: "Avisos",
  unchecked: "Não conferido",
};

const BLOCKS = {
  cause: { Heading: "h5", block: "cause__notices", title: "tax-card__subtitle" },
  card: { Heading: "h4", block: "tax-card__block", title: "tax-card__subtitle" },
} as const;

/** As duas listas de uma causa ou de um cartão. A que não tem nada não aparece. */
export function NoticeBlocks({
  notices,
  place,
}: {
  readonly notices: readonly AuditNotice[];
  readonly place: keyof typeof BLOCKS;
}) {
  const { Heading, block, title } = BLOCKS[place];
  return splitNotices(notices).map(({ kind, items }) => (
    <div key={kind} className={`detail-block--notices ${block}`}>
      <Heading className={`${title} detail-panel__title--notice`}>
        {NOTICE_TITLES[kind]} ({items.length})
      </Heading>
      <NoticeList notices={items} />
    </div>
  ));
}

const DOCUMENT_BLOCKS: Readonly<Record<NoticeKind, { title: string; hint: string }>> = {
  warning: {
    title: "Avisos da nota inteira",
    hint: "Algo na nota contraria uma orientação oficial ou não combina com outro dado dela, mas a fonte não basta para dizer que é erro. Não conta como divergência.",
  },
  unchecked: {
    title: "Não conferido na nota inteira",
    hint: "O que esta versão não conseguiu conferir: grupos especiais fora do recálculo, grupos ausentes cuja exigência não pôde ser confirmada ou valores sem fonte oficial para comparar. Não aponta problema na nota nem conta como divergência.",
  },
};

/** As duas listas do que vale para a nota inteira, cada uma com a explicação do que ela traz. */
export function DocumentNotices({ notices }: { readonly notices: readonly AuditNotice[] }) {
  return splitNotices(notices).map(({ kind, items }) => (
    <div key={kind} className="detail-block detail-block--notices">
      <h3 className="detail-panel__title detail-panel__title--notice">
        {DOCUMENT_BLOCKS[kind].title} ({items.length})
      </h3>
      <p className="detail-panel__notice-hint">{DOCUMENT_BLOCKS[kind].hint}</p>
      <NoticeList notices={items} />
    </div>
  ));
}
