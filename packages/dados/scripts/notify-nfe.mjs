import fs from "node:fs";
import process from "node:process";
import { parseReport, syncIssues } from "./nfe/issues.mjs";
import { gh } from "./robot/gh.mjs";

/** Sem o arquivo do resultado, a verificação não terminou: isso também é avisado. */
function readReport(file) {
  return file && fs.existsSync(file) ? parseReport(fs.readFileSync(file, "utf8")) : null;
}

const actions = syncIssues({
  report: readReport(process.env.REPORT_FILE),
  runUrl: process.env.RUN_URL ?? "não informada",
  proposalResults: { build: process.env.BUILD_RESULT, propose: process.env.PROPOSE_RESULT },
  gh,
});
console.log(
  `Issue de tabela: ${actions.tables}. Issue de documento: ${actions.documents}. Issue de falha de acesso: ${actions.failure}. Issue de falha na proposta: ${actions.proposal}.`,
);
