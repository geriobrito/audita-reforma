import fs from "node:fs";
import process from "node:process";
import { runCheck, takeSnapshot } from "./nfse/check.mjs";
import {
  KNOWN_FILES_PATH,
  KNOWN_LAW_PATH,
  REGISTRY_PATH,
  readKnown,
  readKnownLaw,
} from "./nfse/known.mjs";
import { readRegisteredExcerpts } from "./nfse/law.mjs";
import { parseRegistry } from "./nfse/registry.mjs";
import { formatSummary } from "./nfse/report.mjs";
import { allowSlowConnections, probeHost } from "./robot/network.mjs";
import { toBrasiliaDate } from "./robot/text.mjs";

const USAGE = "Uso: check-nfse.mjs [--write-known | --report-file <caminho>]";

function readOptions([option, value, ...rest]) {
  if (option === undefined) {
    return { shouldWrite: false, reportFile: null };
  }
  if (option === "--write-known" && value === undefined) {
    return { shouldWrite: true, reportFile: null };
  }
  if (option !== "--report-file" || value === undefined || rest.length > 0) {
    throw new Error(USAGE);
  }
  return { shouldWrite: false, reportFile: value };
}

/** Grava o que existe hoje nas fontes oficiais, para revisão no diff. */
async function writeKnown(registry, excerpts) {
  const { known, law } = await takeSnapshot({ registry, excerpts });
  const checkedAt = toBrasiliaDate(Date.now());
  const save = (file, content) =>
    fs.writeFileSync(file, `${JSON.stringify({ checkedAt, ...content }, null, 2)}\n`, "utf8");
  save(KNOWN_FILES_PATH, known);
  save(KNOWN_LAW_PATH, law);
  console.log(
    `Listas gravadas: ${known.files.length} arquivos, ${known.notices.length} notícias e ${law.norms.length} normas. Revise o diff antes do commit.`,
  );
}

/** Só lê as fontes oficiais e grava o resultado: quem abre issue é outro job. */
async function main() {
  const { shouldWrite, reportFile } = readOptions(process.argv.slice(2));
  allowSlowConnections();
  const registry = parseRegistry(fs.readFileSync(REGISTRY_PATH, "utf8"));
  const excerpts = readRegisteredExcerpts();
  if (shouldWrite) {
    await writeKnown(registry, excerpts);
    return;
  }

  const result = await runCheck({
    registry,
    excerpts,
    known: readKnown(registry),
    knownLaw: readKnownLaw(excerpts),
    // Uma rodada só: no workflow, a tentativa seguinte começa em outra máquina.
    rounds: 1,
    probeFn: probeHost,
  });
  const summary = formatSummary(result);
  console.log(summary);
  if (reportFile !== null) {
    fs.writeFileSync(reportFile, JSON.stringify(result.report), "utf8");
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary, "utf8");
  }
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `complete=${result.report.complete}\n`, "utf8");
  }
}

await main();
