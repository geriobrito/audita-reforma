import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { parseReport as parseNfeReport } from "./nfe/issues.mjs";
import { parseReport as parseNfseReport } from "./nfse/issues.mjs";
import { chooseReading, formatChoice } from "./robot/choose.mjs";

const PARSERS = { nfe: parseNfeReport, nfse: parseNfseReport };

const [robot, readingsDir, reportFile] = process.argv.slice(2);
if (!Object.hasOwn(PARSERS, robot ?? "") || readingsDir === undefined || reportFile === undefined) {
  throw new Error("Uso: choose-reading.mjs <nfe|nfse> <pasta das leituras> <arquivo do resultado>");
}

const names = fs.existsSync(readingsDir) ? fs.readdirSync(readingsDir) : [];
const readings = names.flatMap((name) => {
  const attempt = /^leitura-(\d)\.json$/.exec(name)?.[1];
  const file = path.join(readingsDir, name);
  return attempt === undefined
    ? []
    : [{ attempt: Number(attempt), report: PARSERS[robot](fs.readFileSync(file, "utf8")) }];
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
