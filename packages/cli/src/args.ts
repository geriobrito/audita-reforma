import path from "node:path";
import type { OutputFormat } from "./types.js";

export class CliUsageError extends Error {
  readonly code = "CLI_USAGE_ERROR" as const;

  constructor(message: string) {
    super(message);
    this.name = "CliUsageError";
  }
}

export type ParsedCliCommand =
  | { readonly kind: "help" }
  | { readonly kind: "version" }
  | {
      readonly kind: "conferir";
      readonly inputs: readonly string[];
      readonly format: OutputFormat;
      readonly outputPath: string | null;
      readonly contextPath: string | null;
    };

const VALID_FORMATS: ReadonlySet<string> = new Set<OutputFormat>(["texto", "csv", "json"]);

function parseFormat(raw: string): OutputFormat {
  const normalized = raw.trim().toLowerCase();
  if (!VALID_FORMATS.has(normalized)) {
    throw new CliUsageError(
      `Formato inválido "${raw}". Use um destes valores: texto, csv ou json.`,
    );
  }
  return normalized as OutputFormat;
}

function inferFormatFromOutputPath(outputPath: string | null): OutputFormat {
  if (!outputPath) {
    return "texto";
  }
  const ext = path.extname(outputPath).toLowerCase();
  if (ext === ".csv") {
    return "csv";
  }
  if (ext === ".json") {
    return "json";
  }
  return "texto";
}

export function formatUsageHelp(): string {
  return [
    "Uso:",
    "  audita-reforma conferir <pasta-ou-arquivos...> [--formato texto|csv|json] [--saida <arquivo>] [--contexto <arquivo.json>]",
    "",
    "Comandos:",
    "  conferir       Confere um ou mais XMLs de NF-e (modelo 55) e NFS-e nacional, ou pastas recursivamente",
    "",
    "Opções:",
    "  --formato      Formato da saída: texto (padrão), csv ou json",
    "  --saida        Caminho do arquivo de saída (infere csv/json pela extensão se --formato for omitido)",
    "  --contexto     Arquivo JSON com respostas suas sobre o que o XML não traz, como o regime do emitente",
    "  -h, --help     Exibe esta ajuda",
    "  -v, --version  Exibe a versão da CLI e das tabelas oficiais",
    "",
    "Códigos de saída:",
    "  0  Nenhuma divergência e nenhum erro de arquivo",
    "  1  Uma ou mais notas com divergências ou erro de leitura/parse/ZIP",
    "  2  Erro de uso, argumentos inválidos, pasta ilegível ou limite global excedido, ou arquivo de contexto recusado",
  ].join("\n");
}

export function parseCliArgs(argv: readonly string[]): ParsedCliCommand {
  if (argv.length === 0) {
    throw new CliUsageError("Nenhum comando informado. Use 'audita-reforma conferir <pasta-ou-arquivos...>'.");
  }

  const first = argv[0]!;
  if (first === "-h" || first === "--help") {
    return { kind: "help" };
  }
  if (first === "-v" || first === "--version") {
    return { kind: "version" };
  }
  if (first !== "conferir") {
    throw new CliUsageError(
      `Comando desconhecido "${first}". Use 'audita-reforma conferir <pasta-ou-arquivos...>'.`,
    );
  }

  const inputs: string[] = [];
  let explicitFormat: OutputFormat | null = null;
  let outputPath: string | null = null;
  let contextPath: string | null = null;
  let onlyPositionals = false;

  const setContextPath = (value: string | undefined) => {
    if (value === undefined || value.trim().length === 0) {
      throw new CliUsageError("A opção --contexto exige o caminho do arquivo de contexto.");
    }
    if (contextPath !== null) {
      throw new CliUsageError("Informe --contexto uma única vez, com todas as respostas.");
    }
    contextPath = value;
  };

  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i]!;

    if (onlyPositionals) {
      inputs.push(token);
      continue;
    }

    if (token === "--") {
      onlyPositionals = true;
      continue;
    }

    if (token === "-h" || token === "--help") {
      return { kind: "help" };
    }

    if (token === "--formato") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new CliUsageError("A opção --formato exige um valor (texto, csv ou json).");
      }
      explicitFormat = parseFormat(next);
      i += 1;
      continue;
    }

    if (token.startsWith("--formato=")) {
      explicitFormat = parseFormat(token.slice("--formato=".length));
      continue;
    }

    if (token === "--saida") {
      const next = argv[i + 1];
      if (!next || next.trim().length === 0 || next.startsWith("-")) {
        throw new CliUsageError("A opção --saida exige o caminho do arquivo de destino.");
      }
      outputPath = next;
      i += 1;
      continue;
    }

    if (token.startsWith("--saida=")) {
      const val = token.slice("--saida=".length);
      if (val.trim().length === 0) {
        throw new CliUsageError("A opção --saida exige o caminho do arquivo de destino.");
      }
      outputPath = val;
      continue;
    }

    if (token === "--contexto") {
      const next = argv[i + 1];
      setContextPath(next?.startsWith("-") ? undefined : next);
      i += 1;
      continue;
    }

    if (token.startsWith("--contexto=")) {
      setContextPath(token.slice("--contexto=".length));
      continue;
    }

    if (token.startsWith("-")) {
      throw new CliUsageError(`Opção desconhecida "${token}". Use --help para ver as opções válidas.`);
    }

    inputs.push(token);
  }

  if (inputs.length === 0) {
    throw new CliUsageError("Informe ao menos uma pasta ou arquivo XML para conferir.");
  }

  return {
    kind: "conferir",
    inputs,
    format: explicitFormat ?? inferFormatFromOutputPath(outputPath),
    outputPath,
    contextPath,
  };
}
