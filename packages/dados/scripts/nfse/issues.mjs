import { saveIssue, syncFailureIssue } from "../robot/issues.mjs";
import { formatChangeIssue, formatFailureIssue } from "./report.mjs";

export const CHANGE_ISSUE_TITLE = "[bot] Mudança nas fontes oficiais da NFS-e nacional";
export const FAILURE_ISSUE_TITLE = "[bot] Falha de acesso às fontes oficiais da NFS-e nacional";

/**
 * Abre ou atualiza as duas issues do robô. `report` null significa que a verificação não terminou.
 * A issue de mudança nunca é fechada aqui; a de acesso, só com todas as fontes lidas.
 */
export function syncIssues({ report, runUrl, gh }) {
  const actions = { change: "nenhuma", failure: "nenhuma" };
  if (report !== null && report.changes.length > 0) {
    actions.change = saveIssue(gh, {
      title: CHANGE_ISSUE_TITLE,
      runUrl,
      format: (body) => formatChangeIssue(report, body),
    });
  }

  actions.failure = syncFailureIssue(gh, {
    title: FAILURE_ISSUE_TITLE,
    report,
    runUrl,
    format: formatFailureIssue,
  });
  return actions;
}

/** Lê o resultado do job de verificação; vazio ou malformado conta como verificação interrompida. */
export function parseReport(json) {
  try {
    const report = JSON.parse(json);
    const isValid =
      Array.isArray(report.changes) &&
      Array.isArray(report.failures) &&
      Array.isArray(report.releases) &&
      report.complete === (report.failures.length === 0) &&
      report.sourceCount > 0;
    return isValid ? report : null;
  } catch {
    return null;
  }
}
