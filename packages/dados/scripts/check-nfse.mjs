import fs from "node:fs";
import process from "node:process";
import { runCheck, takeSnapshot } from "./nfse/check.mjs";
import { KNOWN_FILES_PATH, REGISTRY_PATH, readKnown } from "./nfse/known.mjs";
import { parseRegistry } from "./nfse/registry.mjs";
import { formatSummary } from "./nfse/report.mjs";
import { allowSlowConnections } from "./robot/network.mjs";
import { toBrasiliaDate } from "./robot/text.mjs";

const USAGE = "Uso: check-nfse.mjs [--write-known]";

/** Grava a lista do que existe hoje no portal, para revisão no diff. */
async function writeKnown(registry) {
  const snapshot = await takeSnapshot({ registry });
  const content = { checkedAt: toBrasiliaDate(Date.now()), ...snapshot };
  fs.writeFileSync(KNOWN_FILES_PATH, `${JSON.stringify(content, null, 2)}\n`, "utf8");
  console.log(
    `Lista gravada: ${snapshot.files.length} arquivos e ${snapshot.notices.length} notícias. Revise o diff antes do commit.`,
  );
}

async function main() {
  allowSlowConnections();
  const args = process.argv.slice(2);
  const shouldWrite = args.includes("--write-known");
  if (args.some((arg) => arg !== "--write-known")) {
    throw new Error(USAGE);
  }

  const registry = parseRegistry(fs.readFileSync(REGISTRY_PATH, "utf8"));
  if (shouldWrite) {
    await writeKnown(registry);
    return;
  }

  const result = await runCheck({ registry, known: readKnown(registry) });
  const summary = formatSummary(result);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary, "utf8");
  }
  if (process.env.GITHUB_OUTPUT) {
    // JSON.stringify não gera quebra de linha: o valor cabe em uma linha só do arquivo de saída.
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `report=${JSON.stringify(result.report)}\n`, "utf8");
  }
}

await main();
