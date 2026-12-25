import process from "node:process";
import { parseReport, syncIssues } from "./nfse/issues.mjs";
import { gh } from "./robot/gh.mjs";

const actions = syncIssues({
  report: parseReport(process.env.REPORT ?? ""),
  runUrl: process.env.RUN_URL ?? "não informada",
  gh,
});
console.log(`Issue de mudança: ${actions.change}. Issue de falha de acesso: ${actions.failure}.`);
