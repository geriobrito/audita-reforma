import fs from "node:fs";
import path from "node:path";
import { sha256Buffer } from "../parsers.mjs";
import { joinLines } from "../robot/items.mjs";

export const BRANCH = "bot/atualiza-tabelas";
export const PR_TITLE = "chore(dados): atualiza tabelas oficiais IBS/CBS";
/** O GitHub recusa texto com mais de 65.536 caracteres. */
const MAX_BODY_LENGTH = 60_000;
const BOT = { name: "github-actions[bot]", email: "41898282+github-actions[bot]@users.noreply.github.com" };

/** Só estes arquivos passam do job que gera para o que escreve; o resto do artefato é ignorado. */
export const GENERATED_FILES = [
  "manifest.ts",
  "cst.ts",
  "cclasstrib.ts",
  "ccredpres.ts",
  "cbs-rates.ts",
  "gov-purchase-reductions.ts",
];

/** A data da coleta muda em toda execução e não é conteúdo novo. */
const withoutCollectedAt = (text) =>
  text.replaceAll("\r\n", "\n").replace(/"collectedAt":\s*"\d{4}-\d{2}-\d{2}"/g, '"collectedAt": ""');

/** Links da reforma que saem dos domínios oficiais, para constar no pull request. */
export function formatExternalLinks(externalLinks) {
  if (externalLinks.length === 0) {
    return [];
  }
  return [
    "### Links da reforma fora dos domínios oficiais",
    "",
    "As páginas do Portal apontam para fora dele. **O robô não abriu nem baixou estes endereços:** confira antes de acessar.",
    "",
    // Em código, o endereço não vira link nem menção; a crase é a única forma de sair dele.
    ...externalLinks.map(({ url, title }) => `- ${title}: \`${url.replace(/[`\s<>]/g, "").slice(0, 300)}\``),
    "",
  ];
}

/**
 * Leva os arquivos gerados para a branch do robô e abre ou atualiza o pull request. Conteúdo já
 * proposto não gera commit nem push, mesmo que o mantenedor tenha fechado o pull request sem aceitar.
 */
export function proposeUpdate({ run, sourceDir, targetDir, bodyFile, externalLinks = [] }) {
  const files = GENERATED_FILES.map((name) => ({
    name,
    next: fs.readFileSync(path.join(sourceDir, name), "utf8"),
    current: fs.readFileSync(path.join(targetDir, name), "utf8"),
  }));
  if (files.every(({ next, current }) => withoutCollectedAt(next) === withoutCollectedAt(current))) {
    return "nenhuma alteração nas tabelas geradas";
  }

  const content = files.map(({ name, next }) => `${name}\n${withoutCollectedAt(next)}`).join("\n");
  const marker = `<!-- robo-nfe:proposta ${sha256Buffer(Buffer.from(content, "utf8"))} -->`;
  const pullRequests = JSON.parse(
    run("gh", [
      ...["pr", "list", "--head", BRANCH, "--base", "main", "--state", "all", "--limit", "100"],
      ...["--json", "number,state,body,isCrossRepository"],
    ]),
  ).filter(({ isCrossRepository }) => !isCrossRepository);
  const proposed = pullRequests.find(({ body }) => body.includes(marker));
  if (proposed !== undefined) {
    return `conteúdo já proposto no pull request #${proposed.number}`;
  }

  for (const { name, next } of files) {
    fs.writeFileSync(path.join(targetDir, name), next, "utf8");
  }
  run("git", ["config", "user.name", BOT.name]);
  run("git", ["config", "user.email", BOT.email]);
  run("git", ["checkout", "-B", BRANCH]);
  run("git", ["add", "--", ...files.map(({ name }) => path.join(targetDir, name))]);
  run("git", ["commit", "-m", PR_TITLE]);
  run("gh", ["auth", "setup-git"]);

  const push = ["push", "origin", `HEAD:refs/heads/${BRANCH}`];
  if (run("git", ["ls-remote", "--heads", "origin", `refs/heads/${BRANCH}`]).trim() !== "") {
    run("git", ["fetch", "--depth=1", "origin", `refs/heads/${BRANCH}`]);
    const [sha = "", author = ""] = run("git", ["log", "-1", "--format=%H %ae", "FETCH_HEAD"]).trim().split(" ");
    if (author !== BOT.email) {
      throw new Error(`A branch ${BRANCH} tem commit de outra pessoa: o robô não a sobrescreve.`);
    }
    push.splice(1, 0, `--force-with-lease=refs/heads/${BRANCH}:${sha}`);
  }
  run("git", push);

  const summary = fs.readFileSync(bodyFile, "utf8");
  const body = joinLines([
    summary.length > MAX_BODY_LENGTH
      ? `${summary.slice(0, MAX_BODY_LENGTH)}\n\nResumo cortado pelo limite do GitHub: veja o diff.\n`
      : summary,
    ...formatExternalLinks(externalLinks.slice(0, 10)),
    marker,
  ]);
  const open = pullRequests.find(({ state }) => state === "OPEN");
  if (open !== undefined) {
    run("gh", ["pr", "edit", String(open.number), "--title", PR_TITLE, "--body-file", "-"], body);
    return `pull request #${open.number} atualizado`;
  }
  run(
    "gh",
    ["pr", "create", "--base", "main", "--head", BRANCH, "--title", PR_TITLE, "--body-file", "-"],
    body,
  );
  return "pull request aberto";
}
