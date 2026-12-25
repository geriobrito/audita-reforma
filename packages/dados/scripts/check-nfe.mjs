import fs from "node:fs";
import process from "node:process";
import { readCatalog } from "./nfe/catalog.mjs";
import { runCheck } from "./nfe/check.mjs";
import { readKnown } from "./nfe/known.mjs";
import { formatSummary } from "./nfe/report.mjs";

const USAGE = "Uso: check-nfe.mjs [--report-file <caminho>]";

function readReportFile([option, file, ...rest]) {
  if (option === undefined) {
    return null;
  }
  if (option !== "--report-file" || file === undefined || rest.length > 0) {
    throw new Error(USAGE);
  }
  return file;
}

/** Só lê as fontes oficiais e grava o resultado: quem abre issue ou pull request é outro job. */
async function main() {
  const reportFile = readReportFile(process.argv.slice(2));
  const result = await runCheck({ known: readKnown(), catalog: readCatalog() });
  const summary = formatSummary(result);
  console.log(summary);
  if (reportFile !== null) {
    fs.writeFileSync(reportFile, JSON.stringify(result.report), "utf8");
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary, "utf8");
  }
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `can_propose=${result.report.canPropose}\n`, "utf8");
  }
}

await main();
