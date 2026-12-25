import { CRASHED_ITEM, toFailureItems } from "./failures.mjs";

/** Só issue aberta pelo próprio robô: outra com o mesmo título, de outra pessoa, é ignorada. */
function findOpenIssue(gh, title) {
  const issues = JSON.parse(
    gh(["issue", "list", "--state", "open", "--limit", "500", "--json", "number,title,body,author"]),
  );
  return issues
    .filter((issue) => issue.title === title && /^(?:app\/)?github-actions(?:\[bot\])?$/.test(issue.author?.login ?? ""))
    .sort((a, b) => a.number - b.number)[0];
}

/** Cria a issue, comenta só o que é inédito ou apenas atualiza o texto. */
export function saveIssue(gh, { title, runUrl, format }) {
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
 * Issue de falha de acesso. `report` null significa que a verificação não terminou. Só é fechada
 * depois de uma execução completa com todas as fontes lidas.
 */
export function syncFailureIssue(gh, { title, report, runUrl, format }) {
  const items = report === null ? [CRASHED_ITEM] : toFailureItems(report.failures);
  if (items.length > 0) {
    return saveIssue(gh, { title, runUrl, format: (body) => format(items, runUrl, body) });
  }
  if (report?.complete !== true) {
    return "nenhuma";
  }
  const issue = findOpenIssue(gh, title);
  if (issue === undefined) {
    return "nenhuma";
  }
  const comment = `As ${report.sourceCount} fontes foram lidas e reconhecidas nesta execução: ${runUrl}`;
  gh(["issue", "close", String(issue.number), "--comment", comment]);
  return "fechada";
}
