import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { GENERATED_DIR } from "./nfe/catalog.mjs";
import { parseReport } from "./nfe/issues.mjs";
import { proposeUpdate } from "./nfe/propose.mjs";

const [artifactDir, reportFile] = process.argv.slice(2);
if (artifactDir === undefined || reportFile === undefined) {
  throw new Error("Uso: propose-nfe.mjs <pasta do artefato> <arquivo do resultado>");
}

/** Chama o programa sem shell; o texto vai pela entrada padrão. */
function run(command, args, input = "") {
  return execFileSync(command, args, {
    shell: false,
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  });
}

const report = parseReport(fs.readFileSync(reportFile, "utf8"));
const outcome = proposeUpdate({
  run,
  sourceDir: path.join(artifactDir, "generated"),
  targetDir: GENERATED_DIR,
  bodyFile: path.join(artifactDir, "pr-body.md"),
  externalLinks: report?.externalLinks ?? [],
});
console.log(`Proposta de atualização: ${outcome}.`);
