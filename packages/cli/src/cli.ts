import fs from "node:fs";
import path from "node:path";
import { CliUsageError, formatUsageHelp, parseCliArgs } from "./args.js";
import { formatCliBanner } from "./banner.js";
import { formatReportAsCsv } from "./formatters/csv.js";
import { formatReportAsJson } from "./formatters/json.js";
import { formatReportAsText, formatSavedFileNotice } from "./formatters/text.js";
import { determineExitCode, runBatchAudit } from "./runner.js";
import { CliInputError } from "./scanner.js";
import type { BatchLimits, CliExitCode } from "./types.js";

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly cwd?: string;
  readonly limits?: Partial<BatchLimits>;
}

const DEFAULT_IO: CliIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
};

function writeOutputFile(outputPath: string, content: string, cwd: string): string {
  const resolved = path.resolve(cwd, outputPath);
  if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
    throw new CliInputError(
      "INPUT_READ_ERROR",
      `O caminho de saída "${outputPath}" aponta para um diretório existente; informe um nome de arquivo.`,
    );
  }
  const parentDir = path.dirname(resolved);
  fs.mkdirSync(parentDir, { recursive: true });
  fs.writeFileSync(resolved, content, "utf8");
  return resolved;
}

export function runCli(argv: readonly string[], io: CliIo = DEFAULT_IO): CliExitCode {
  try {
    const command = parseCliArgs(argv);

    if (command.kind === "help") {
      io.stdout(`${formatCliBanner()}\n\n${formatUsageHelp()}\n`);
      return 0;
    }

    if (command.kind === "version") {
      io.stdout(`${formatCliBanner()}\n`);
      return 0;
    }

    const cwd = io.cwd ?? process.cwd();
    const report = runBatchAudit(command.inputs, {
      cwd,
      ...(io.limits ? { limits: io.limits } : {}),
    });

    const rendered =
      command.format === "csv"
        ? formatReportAsCsv(report, { includeBom: command.outputPath !== null })
        : command.format === "json"
          ? formatReportAsJson(report)
          : formatReportAsText(report);

    if (command.outputPath !== null) {
      const savedPath = writeOutputFile(command.outputPath, rendered, cwd);
      io.stdout(formatSavedFileNotice(savedPath, report));
    } else {
      io.stdout(rendered);
    }

    return determineExitCode(report.summary);
  } catch (err) {
    if (err instanceof CliUsageError) {
      io.stderr(`Erro de uso: ${err.message}\n\n${formatUsageHelp()}\n`);
      return 2;
    }
    if (err instanceof CliInputError) {
      io.stderr(`Erro [${err.code}]: ${err.message}\n`);
      return 2;
    }
    const message = err instanceof Error ? err.message : "Erro inesperado na execução da CLI.";
    io.stderr(`Erro: ${message}\n`);
    return 2;
  }
}
