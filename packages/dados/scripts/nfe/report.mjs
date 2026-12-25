import { formatFailure, formatFailureBody } from "../robot/failures.mjs";
import { joinLines, mergeItems } from "../robot/items.mjs";

const ROBOT = "robo-nfe";
const SYNC_COMMAND = "`npm run sync:nfe --workspace=@audita-reforma/dados`";

function formatChangeBody({ intro, steps, changes, hasFailures, previousBody }) {
  return mergeItems(ROBOT, changes, previousBody, (current, earlier, marker) =>
    joinLines([
      intro,
      "",
      ...(hasFailures
        ? ["Parte das fontes não pôde ser lida nesta execução. Veja a issue de falha de acesso.", ""]
        : []),
      "### Mudanças",
      "",
      ...current.flatMap((item) => [item, ""]),
      ...(earlier.length > 0
        ? ["### Avisadas antes e não vistas nesta execução", "", ...earlier.flatMap((item) => [item, ""])]
        : []),
      "### O que fazer",
      "",
      ...steps.map((step, index) => `${index + 1}. ${step}`),
      "",
      marker,
    ]),
  );
}

export function formatTableIssue(report, previousBody = "") {
  return formatChangeBody({
    intro:
      "As tabelas de IBS, CBS e Imposto Seletivo publicadas no Portal da NF-e estão diferentes do que o projeto já revisou. **Nenhum dado nem regra foi alterado.**",
    steps: [
      "Abra o endereço oficial e confira o nome, a versão e o SHA-256.",
      "**Tabela usada pelo pacote, em endereço novo:** atualize `packages/dados/scripts/sources.mjs`, rode `npm run sync:dados` e revise os códigos no diff.",
      "**Tabela usada pelo pacote, trocada no mesmo endereço:** revise o pull request aberto pelo robô.",
      `Rode ${SYNC_COMMAND} para registrar o que foi revisado. Confira no diff cada item incluído.`,
      "Avalie as regras em outro pull request. O robô não altera nenhuma.",
      "Depois do merge, feche esta issue. O robô não a fecha.",
    ],
    changes: report.tableChanges,
    hasFailures: report.failures.length > 0,
    previousBody,
  });
}

export function formatDocumentIssue(report, previousBody = "") {
  return formatChangeBody({
    intro:
      "Há nota técnica, informe, ato, aviso ou cronograma da NF-e diferente do que o projeto já revisou. **Nenhuma regra foi alterada.**",
    steps: [
      "Abra o endereço oficial e leia o que mudou. O robô não lê o conteúdo dos PDFs.",
      "Avalie se alguma regra, data ou texto do projeto precisa mudar, em outro pull request e com a fonte citada.",
      `Rode ${SYNC_COMMAND} para registrar o que foi revisado. Confira no diff cada item incluído.`,
      "Depois do merge, feche esta issue. O robô não a fecha.",
    ],
    changes: report.documentChanges,
    hasFailures: report.failures.length > 0,
    previousBody,
  });
}

export function formatFailureIssue(items, runUrl, previousBody = "") {
  return formatFailureBody({
    robot: ROBOT,
    sources: "da NF-e",
    scriptsPath: "packages/dados/scripts/nfe/",
    accessHint:
      " Se ele abrir normalmente, a rede do GitHub é que não conectou nas três tentativas: rode `npm run check:dados` no seu computador, que faz a mesma conferência.",
    items,
    runUrl,
    previousBody,
  });
}

/** Falha ao importar, testar ou abrir o PR: não é queda de rede nem mudança, e tem issue própria. */
export function formatProposalIssue(items, runUrl, previousBody = "") {
  return mergeItems(ROBOT, items, previousBody, (current, earlier, marker) =>
    joinLines([
      "Uma tabela importada pelo pacote mudou no Portal da NF-e, e o robô não conseguiu propor a atualização. **Nenhum dado foi alterado.**",
      "",
      `Última execução com falha: ${runUrl}`,
      "",
      "### Falha",
      "",
      ...[...current, ...earlier].flatMap((item) => [item, ""]),
      "### O que fazer",
      "",
      "1. Abra a execução e veja a etapa que falhou.",
      "2. **Importação ou teste:** a planilha pode ter mudado de formato. Ajuste `packages/dados/scripts/` e rode `npm run sync:dados`.",
      '3. **Abertura do pull request:** confira em Settings > Actions > General se "Allow GitHub Actions to create and approve pull requests" está ativo.',
      "4. Depois de resolver, feche esta issue. O robô não a fecha.",
      "",
      marker,
    ]),
  );
}

export function formatSummary({ report, allChanges, others }) {
  const list = (items) => (items.length > 0 ? items : ["- Nenhum item."]);
  return joinLines([
    "## Fontes oficiais da NF-e",
    "",
    `Fontes consultadas: ${report.sourceCount}. Mudanças: ${allChanges.length}. Falhas: ${report.failures.length}.`,
    "",
    "### Mudanças",
    "",
    ...list(allChanges.map(({ title }) => `- ${title}`)),
    "",
    "### Falhas de acesso ou de leitura",
    "",
    ...list(report.failures.map(formatFailure)),
    "",
    "### Novidades sem relação com a reforma",
    "",
    ...list(others.map((text) => `- ${text}`)),
  ]);
}
