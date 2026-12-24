import { execFileSync } from "node:child_process";
import process from "node:process";
import { parseReport, syncIssues } from "./nfse/issues.mjs";

/** Chama o `gh` sem shell; o texto vai pela entrada padrão. */
function gh(args, input = "") {
  return execFileSync("gh", args, {
    shell: false,
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60_000,
  });
}

const actions = syncIssues({
  report: parseReport(process.env.REPORT ?? ""),
  runUrl: process.env.RUN_URL ?? "não informada",
  gh,
});
console.log(`Issue de mudança: ${actions.change}. Issue de falha de acesso: ${actions.failure}.`);
