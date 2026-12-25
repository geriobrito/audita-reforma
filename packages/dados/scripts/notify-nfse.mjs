import fs from "node:fs";
import process from "node:process";
import { parseReport, syncIssues } from "./nfse/issues.mjs";
import { gh } from "./robot/gh.mjs";

/** Sem o arquivo do resultado, a verificação não terminou: isso também é avisado. */
function readReport(file) {
  return file && fs.existsSync(file) ? parseReport(fs.readFileSync(file, "utf8")) : null;
}

const actions = syncIssues({
  report: readReport(process.env.REPORT_FILE),
  runUrl: process.env.RUN_URL ?? "não informada",
  gh,
});
console.log(`Issue de mudança: ${actions.change}. Issue de falha de acesso: ${actions.failure}.`);
