import { formatFailureBody } from "../robot/failures.mjs";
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
      "As fontes oficiais da NFS-e nacional estão diferentes do registrado em `docs/fontes-nfse.md`. **Nenhuma regra foi alterada.**",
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
      "2. Atualize `docs/fontes-nfse.md` e rode `npm run sync:nfse --workspace=@audita-reforma/dados`. Revise no diff cada item incluído.",
      "3. Avalie as regras em outro pull request. O robô não altera nenhuma.",
      "4. Depois do merge, feche esta issue. O robô não a fecha.",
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
    items,
    runUrl,
    previousBody,
  });
}

export function formatSummary({ report, allChanges, externalLinks, otherNotices }) {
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
    ...list(report.failures.map(({ source, url, message }) => `- ${source}: ${message}. ${formatUrl(url)}`)),
    "",
    "### Cronograma da NT 009",
    "",
    ...formatSchedule(report.releases),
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
