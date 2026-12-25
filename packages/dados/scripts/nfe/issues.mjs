import { saveIssue, syncFailureIssue } from "../robot/issues.mjs";
import {
  formatDocumentIssue,
  formatFailureIssue,
  formatProposalIssue,
  formatTableIssue,
} from "./report.mjs";

export const TABLE_ISSUE_TITLE = "[bot] Tabela oficial de IBS/CBS nova ou alterada no Portal da NF-e";
export const DOCUMENT_ISSUE_TITLE = "[bot] Nota técnica, aviso ou cronograma novo da NF-e";
export const FAILURE_ISSUE_TITLE = "[bot] Falha de acesso às fontes oficiais da NF-e";
export const PROPOSAL_ISSUE_TITLE = "[bot] Falha ao propor a atualização das tabelas da NF-e";

const FAILED_RESULTS = ["failure", "cancelled"];

/** Um item por etapa que falhou; as outras etapas nem rodaram ou deram certo. */
export function toProposalItems({ build, propose }) {
  const steps = [
    { id: "importacao", result: build, title: "Importação ou testes da tabela nova" },
    { id: "pull-request", result: propose, title: "Envio da branch ou abertura do pull request" },
  ];
  return steps
    .filter(({ result }) => FAILED_RESULTS.includes(result))
    .map(({ id, result, title }) => ({
      id: `proposta:${id}`,
      revision: "falha",
      title,
      lines: [`- Resultado da etapa: \`${result}\`.`],
    }));
}

/**
 * Abre ou atualiza as quatro issues do robô da NF-e. `report` null significa que a verificação não
 * terminou. Só a de acesso é fechada aqui, e apenas com todas as fontes lidas.
 */
export function syncIssues({ report, runUrl, gh, proposalResults = {} }) {
  const actions = { tables: "nenhuma", documents: "nenhuma", failure: "nenhuma", proposal: "nenhuma" };
  const save = (title, format) => saveIssue(gh, { title, runUrl, format });

  if (report !== null && report.tableChanges.length > 0) {
    actions.tables = save(TABLE_ISSUE_TITLE, (body) => formatTableIssue(report, body));
  }
  if (report !== null && report.documentChanges.length > 0) {
    actions.documents = save(DOCUMENT_ISSUE_TITLE, (body) => formatDocumentIssue(report, body));
  }
  const proposalItems = toProposalItems(proposalResults);
  if (proposalItems.length > 0) {
    actions.proposal = save(PROPOSAL_ISSUE_TITLE, (body) => formatProposalIssue(proposalItems, runUrl, body));
  }
  actions.failure = syncFailureIssue(gh, {
    title: FAILURE_ISSUE_TITLE,
    report,
    runUrl,
    format: formatFailureIssue,
  });
  return actions;
}

/** Lê o resultado da verificação; vazio ou malformado conta como verificação interrompida. */
export function parseReport(json) {
  try {
    const report = JSON.parse(json);
    const isValid =
      [report.tableChanges, report.documentChanges, report.failures, report.externalLinks].every(
        Array.isArray,
      ) &&
      report.complete === (report.failures.length === 0) &&
      report.sourceCount > 0;
    return isValid ? report : null;
  } catch {
    return null;
  }
}
