import { CliUsageError, formatUsageHelp, parseCliArgs } from "./args.js";
import { formatCliBanner } from "./banner.js";
import { isSameFile, readContextFile } from "./context-file.js";
import { generateReportCsv } from "./formatters/csv.js";
import { generateReportJson } from "./formatters/json.js";
import { formatSavedFileNotice, generateReportText } from "./formatters/text.js";
import { writeOutputFile } from "./output-file.js";
import { determineExitCode, runBatchAudit } from "./runner.js";
import { CliInputError } from "./scanner.js";
import type { BatchAuditReport, BatchLimits, CliExitCode, OutputFormat } from "./types.js";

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

function generateReport(
  report: BatchAuditReport,
  format: OutputFormat,
  isFile: boolean,
): Iterable<string> {
  switch (format) {
    case "csv":
      return generateReportCsv(report, { includeBom: isFile });
    case "json":
      return generateReportJson(report);
    case "texto":
      return generateReportText(report);
  }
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
    const { contextPath, outputPath } = command;
    if (contextPath !== null && outputPath !== null && isSameFile(contextPath, outputPath, cwd)) {
      throw new CliUsageError("--saida não pode apontar para o arquivo de --contexto.");
    }
    const report = runBatchAudit(command.inputs, {
      cwd,
      ...(contextPath !== null
        ? {
            context: readContextFile(contextPath, cwd),
            onWarning: (message: string) => io.stderr(`Atenção: ${message}\n`),
          }
        : {}),
      ...(io.limits ? { limits: io.limits } : {}),
    });

    const parts = generateReport(report, command.format, command.outputPath !== null);
    if (command.outputPath !== null) {
      const savedPath = writeOutputFile(command.outputPath, parts, cwd);
      io.stdout(formatSavedFileNotice(savedPath, report));
    } else {
      for (const part of parts) {
        io.stdout(part);
      }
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
