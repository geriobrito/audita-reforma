import { CRASHED_ITEM, formatChangeIssue, formatFailureIssue, toFailureItems } from "./report.mjs";

export const CHANGE_ISSUE_TITLE = "[bot] Mudança nas fontes oficiais da NFS-e nacional";
export const FAILURE_ISSUE_TITLE = "[bot] Falha de acesso às fontes oficiais da NFS-e nacional";

/** Só issue aberta pelo próprio robô: outra com o mesmo título, de outra pessoa, é ignorada. */
function findOpenIssue(gh, title) {
  const issues = JSON.parse(
    gh(["issue", "list", "--state", "open", "--limit", "500", "--json", "number,title,body,author"]),
  );
  return issues
    .filter((issue) => issue.title === title && /^(?:app\/)?github-actions(?:\[bot\])?$/.test(issue.author?.login ?? ""))
    .sort((a, b) => a.number - b.number)[0];
}

function saveIssue(gh, { title, runUrl, format }) {
  const issue = findOpenIssue(gh, title);
  const { body, newItems, isUnchanged } = format(issue?.body ?? "");
  if (issue === undefined) {
    gh(["issue", "create", "--title", title, "--body-file", "-"], body);
    return "criada";
  }
  // O comentário vem antes: se a edição falhar, o aviso se repete, mas nunca se perde.
  if (newItems.length > 0) {
    const comment = [
      "Conteúdo novo nesta execução:",
      "",
      ...newItems.map((item) => `- ${item.title}`),
      "",
      `Os detalhes estão no texto da issue. Execução: ${runUrl}`,
      "",
    ].join("\n");
    gh(["issue", "comment", String(issue.number), "--body-file", "-"], comment);
  }
  if (!isUnchanged) {
    gh(["issue", "edit", String(issue.number), "--body-file", "-"], body);
  }
  return newItems.length > 0 ? "comentada" : isUnchanged ? "sem alteração" : "texto atualizado";
}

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

  const failureItems = report === null ? [CRASHED_ITEM] : toFailureItems(report.failures);
  if (failureItems.length > 0) {
    actions.failure = saveIssue(gh, {
      title: FAILURE_ISSUE_TITLE,
      runUrl,
      format: (body) => formatFailureIssue(failureItems, runUrl, body),
    });
  } else if (report?.complete === true) {
    const issue = findOpenIssue(gh, FAILURE_ISSUE_TITLE);
    if (issue !== undefined) {
      const comment = `As ${report.sourceCount} fontes foram lidas e reconhecidas nesta execução: ${runUrl}`;
      gh(["issue", "close", String(issue.number), "--comment", comment]);
      actions.failure = "fechada";
    }
  }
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
