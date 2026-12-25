import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { chooseReading, formatChoice } from "./nfe/choose.mjs";
import { parseReport } from "./nfe/issues.mjs";

const [readingsDir, reportFile] = process.argv.slice(2);
if (readingsDir === undefined || reportFile === undefined) {
  throw new Error("Uso: choose-nfe.mjs <pasta das leituras> <arquivo do resultado>");
}

const names = fs.existsSync(readingsDir) ? fs.readdirSync(readingsDir) : [];
const readings = names.flatMap((name) => {
  const attempt = /^leitura-(\d)\.json$/.exec(name)?.[1];
  const file = path.join(readingsDir, name);
  return attempt === undefined
    ? []
    : [{ attempt: Number(attempt), report: parseReport(fs.readFileSync(file, "utf8")) }];
});
const chosen = chooseReading(readings);
if (chosen !== null) {
  // Sem leitura válida o arquivo não existe, e o job de aviso registra que a verificação não terminou.
  fs.writeFileSync(reportFile, JSON.stringify(chosen.report), "utf8");
}
const summary = formatChoice(readings, chosen);
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary, "utf8");
}
if (process.env.GITHUB_OUTPUT) {
  const outputs = [
    `complete=${chosen?.report.complete === true}`,
    `can_propose=${chosen?.report.canPropose === true}`,
  ];
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${outputs.join("\n")}\n`, "utf8");
}
