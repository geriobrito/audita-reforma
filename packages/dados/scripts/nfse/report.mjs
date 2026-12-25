import { formatFailure, formatFailureBody } from "../robot/failures.mjs";
import { joinLines, mergeItems } from "../robot/items.mjs";
import { formatDate, formatUrl } from "../robot/text.mjs";
import { SCHEDULE_PAGE, toPageUrl } from "./sources.mjs";

const ROBOT = "robo-nfse";

function formatStage({ date, deployed }) {
  return `${formatDate(date)}${deployed ? ", implantada" : ", prevista"}`;
}

export function formatSchedule(releases) {
  if (releases.length === 0) {
    return ["O cronograma não pôde ser lido nesta execução."];
  }
  return [
    "| Release | Produção restrita | Produção |",
    "|---|---|---|",
    ...releases.map(
      ({ release, restricted, production }) =>
        `| Release ${release} | ${formatStage(restricted)} | ${formatStage(production)} |`,
    ),
  ];
}

export function formatChangeIssue(report, previousBody = "") {
  return mergeItems(ROBOT, report.changes, previousBody, (current, earlier, marker) =>
    joinLines([
      "As fontes oficiais da NFS-e nacional, ou os trechos da LC 214/2025 usados pela CR109, estão diferentes do que o projeto já revisou. **Nenhuma regra foi alterada.**",
      "",
      ...(report.failures.length > 0
        ? ["Parte das fontes não pôde ser lida nesta execução. Veja a issue de falha de acesso.", ""]
        : []),
      "### Mudanças",
      "",
      ...current.flatMap((item) => [item, ""]),
      ...(earlier.length > 0
        ? ["### Avisadas antes e não vistas nesta execução", "", ...earlier.flatMap((item) => [item, ""])]
        : []),
      "### Cronograma da NT 009 na página oficial",
      "",
      ...formatSchedule(report.releases),
      "",
      `Fonte: ${formatUrl(toPageUrl(SCHEDULE_PAGE.path))}`,
      "",
      "### O que fazer",
      "",
      "1. Abra o endereço oficial e confira a versão e o SHA-256.",
      "2. **Portal da NFS-e:** atualize `docs/fontes-nfse.md`.",
      "3. **LC 214/2025:** leia a norma e a vigência, e revise as listas e os hashes de `packages/dados/src/nbs-lists.ts`.",
      "4. Rode `npm run sync:nfse --workspace=@audita-reforma/dados` para registrar o que foi revisado. Revise no diff cada item incluído.",
      "5. Avalie as regras em outro pull request. O robô não altera nenhuma.",
      "6. Depois do merge, feche esta issue. O robô não a fecha.",
      "",
      marker,
    ]),
  );
}

export function formatFailureIssue(items, runUrl, previousBody = "") {
  return formatFailureBody({
    robot: ROBOT,
    sources: "da NFS-e nacional",
    scriptsPath: "packages/dados/scripts/nfse/",
    accessHint:
      " Se ele abrir normalmente, a rede do GitHub é que não conectou nas três tentativas: rode `npm run check:nfse --workspace=@audita-reforma/dados` no seu computador, que faz a mesma conferência.",
    items,
    runUrl,
    previousBody,
  });
}

export function formatSummary({ report, allChanges, externalLinks, otherNotices, otherNorms }) {
  const list = (items) => (items.length > 0 ? items : ["- Nenhum item."]);
  return joinLines([
    "## Fontes oficiais da NFS-e nacional",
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
    "### Cronograma da NT 009",
    "",
    ...formatSchedule(report.releases),
    "",
    "### Outras alterações da LC 214/2025, sem relação com a CR109",
    "",
    ...list(otherNorms.map((name) => `- ${name}`)),
    "",
    "### Notícias novas sem relação com o leiaute",
    "",
    ...list(otherNotices.map(({ title, url }) => `- ${title}: ${formatUrl(url)}`)),
    "",
    "### Links fora dos domínios permitidos, ignorados e não abertos",
    "",
    ...list(externalLinks.map((url) => `- \`${url.replace(/[`\s]/g, "").slice(0, 300)}\``)),
  ]);
}
