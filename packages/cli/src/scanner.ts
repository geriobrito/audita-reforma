import fs from "node:fs";
import path from "node:path";
import { DEFAULT_BATCH_LIMITS } from "@audita-reforma/core";
import type { BatchFileErrorCode, BatchLimits } from "./types.js";

export { DEFAULT_BATCH_LIMITS };

export type CliInputErrorCode =
  | "INPUT_NOT_FOUND"
  | "INPUT_READ_ERROR"
  | "BATCH_FILE_LIMIT_EXCEEDED"
  | "BATCH_SIZE_LIMIT_EXCEEDED"
  | "CONTEXT_FILE_INVALID";

export class CliInputError extends Error {
  readonly code: CliInputErrorCode;

  constructor(code: CliInputErrorCode, message: string) {
    super(message);
    this.name = "CliInputError";
    this.code = code;
  }
}

export type ScannedEntry =
  | {
      readonly kind: "xml";
      readonly filePath: string;
      readonly realPath: string;
      readonly displayPath: string;
      readonly sizeBytes: number;
    }
  | {
      readonly kind: "error";
      readonly filePath: string;
      readonly displayPath: string;
      readonly code: BatchFileErrorCode;
      readonly message: string;
    };

function toDisplayPath(targetPath: string, cwd: string): string {
  const rel = path.relative(cwd, targetPath);
  const chosen = rel.length > 0 && !rel.startsWith("..") && !path.isAbsolute(rel) ? rel : targetPath;
  return chosen.split(path.sep).join("/");
}

export function normalizePathKey(p: string): string {
  return process.platform === "win32" ? p.toLowerCase() : p;
}

function resolveRealPath(targetPath: string): string {
  return fs.realpathSync.native ? fs.realpathSync.native(targetPath) : fs.realpathSync(targetPath);
}

/**
 * Verifica se `realTarget` está contido dentro de `realRoot` (ou é igual a ele),
 * impedindo travessia por symlinks para fora da pasta informada.
 */
export function isPathInsideRoot(realRoot: string, realTarget: string): boolean {
  const normalizedRoot = normalizePathKey(path.resolve(realRoot));
  const normalizedTarget = normalizePathKey(path.resolve(realTarget));
  const rel = path.relative(normalizedRoot, normalizedTarget);
  if (rel === "") {
    return true;
  }
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function compareEntryNames(a: string, b: string): number {
  const cmp = a.localeCompare(b, "en");
  if (cmp !== 0) {
    return cmp;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

function formatLimitBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mib = Math.round((bytes / (1024 * 1024)) * 10) / 10;
    return `${mib} MiB`;
  }
  return `${bytes} bytes`;
}

export function scanInputPaths(
  inputs: readonly string[],
  limits: Omit<BatchLimits, "maxOccurrences"> = DEFAULT_BATCH_LIMITS,
  cwd: string = process.cwd(),
): readonly ScannedEntry[] {
  const entries: ScannedEntry[] = [];
  const seenFiles = new Set<string>();
  let discoveredCount = 0;
  let accumulatedBytes = 0;

  const incrementFileCount = () => {
    discoveredCount += 1;
    if (discoveredCount > limits.maxFiles) {
      throw new CliInputError(
        "BATCH_FILE_LIMIT_EXCEEDED",
        `Limite de segurança excedido: o lote possui mais de ${limits.maxFiles} arquivos.`,
      );
    }
  };

  const registerFileCandidate = (
    filePath: string,
    realPath: string,
    sizeBytes: number,
    explicitInput: boolean,
  ) => {
    const ext = path.extname(filePath).toLowerCase();
    const displayPath = toDisplayPath(filePath, cwd);

    if (ext === ".zip") {
      incrementFileCount();
      entries.push({
        kind: "error",
        filePath,
        displayPath,
        code: "ZIP_NOT_SUPPORTED",
        message:
          "Arquivos ZIP ainda não são suportados nesta versão; descompacte os XMLs em uma pasta e rode novamente.",
      });
      return;
    }

    if (ext !== ".xml") {
      if (explicitInput) {
        incrementFileCount();
        entries.push({
          kind: "error",
          filePath,
          displayPath,
          code: "UNSUPPORTED_FILE_TYPE",
          message: `Tipo de arquivo não suportado (${ext || "sem extensão"}); informe arquivos XML de NF-e ou NFS-e (.xml).`,
        });
      }
      return;
    }

    const dedupKey = normalizePathKey(realPath);
    if (seenFiles.has(dedupKey)) {
      return;
    }
    seenFiles.add(dedupKey);
    incrementFileCount();

    if (sizeBytes > limits.maxFileBytes) {
      entries.push({
        kind: "error",
        filePath,
        displayPath,
        code: "FILE_TOO_LARGE",
        message: `Arquivo excede o limite máximo permitido de ${formatLimitBytes(limits.maxFileBytes)}.`,
      });
      return;
    }

    if (accumulatedBytes + sizeBytes > limits.maxTotalBytes) {
      throw new CliInputError(
        "BATCH_SIZE_LIMIT_EXCEEDED",
        `Volume total do lote excede o limite máximo permitido de ${formatLimitBytes(limits.maxTotalBytes)}.`,
      );
    }
    accumulatedBytes += sizeBytes;

    entries.push({
      kind: "xml",
      filePath,
      realPath,
      displayPath,
      sizeBytes,
    });
  };

  const walkDirectory = (dirPath: string, realRoot: string, visitedDirs: Set<string>) => {
    let dirEntries: fs.Dirent[];
    try {
      dirEntries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      const displayPath = toDisplayPath(dirPath, cwd);
      entries.push({
        kind: "error",
        filePath: dirPath,
        displayPath,
        code: "FILE_READ_ERROR",
        message: `Não foi possível ler o subdiretório "${displayPath}".`,
      });
      return;
    }

    dirEntries.sort((a, b) => compareEntryNames(a.name, b.name));

    for (const dirent of dirEntries) {
      const fullPath = path.join(dirPath, dirent.name);
      const displayPath = toDisplayPath(fullPath, cwd);
      const ext = path.extname(dirent.name).toLowerCase();

      let lstat: fs.Stats;
      try {
        lstat = fs.lstatSync(fullPath);
      } catch {
        if (ext === ".xml" || ext === ".zip") {
          incrementFileCount();
          entries.push({
            kind: "error",
            filePath: fullPath,
            displayPath,
            code: "FILE_READ_ERROR",
            message: "Não foi possível inspecionar os metadados do arquivo.",
          });
        }
        continue;
      }

      if (lstat.isSymbolicLink()) {
        let realTarget: string;
        try {
          realTarget = resolveRealPath(fullPath);
        } catch {
          if (ext === ".xml" || ext === ".zip") {
            incrementFileCount();
            entries.push({
              kind: "error",
              filePath: fullPath,
              displayPath,
              code: "FILE_READ_ERROR",
              message: "Link simbólico quebrado ou inacessível.",
            });
          }
          continue;
        }

        if (!isPathInsideRoot(realRoot, realTarget)) {
          if (ext === ".xml" || ext === ".zip") {
            incrementFileCount();
            entries.push({
              kind: "error",
              filePath: fullPath,
              displayPath,
              code: "SYMLINK_OUTSIDE_ROOT",
              message:
                "Link simbólico aponta para fora da pasta informada e foi recusado por segurança.",
            });
          }
          continue;
        }

        let targetStat: fs.Stats;
        try {
          targetStat = fs.statSync(realTarget);
        } catch {
          if (ext === ".xml" || ext === ".zip") {
            incrementFileCount();
            entries.push({
              kind: "error",
              filePath: fullPath,
              displayPath,
              code: "FILE_READ_ERROR",
              message: "Destino do link simbólico inacessível.",
            });
          }
          continue;
        }

        if (targetStat.isDirectory()) {
          const dirKey = normalizePathKey(realTarget);
          if (!visitedDirs.has(dirKey)) {
            visitedDirs.add(dirKey);
            walkDirectory(fullPath, realRoot, visitedDirs);
          }
        } else if (targetStat.isFile()) {
          registerFileCandidate(fullPath, realTarget, targetStat.size, false);
        }
        continue;
      }

      if (lstat.isDirectory()) {
        let realSubDir: string;
        try {
          realSubDir = resolveRealPath(fullPath);
        } catch {
          continue;
        }
        // Em Windows, junções NTFS podem aparecer como diretório sem isSymbolicLink=true;
        // validar contenção em realRoot bloqueia também junções apontando para fora da pasta.
        if (!isPathInsideRoot(realRoot, realSubDir)) {
          continue;
        }
        const dirKey = normalizePathKey(realSubDir);
        if (!visitedDirs.has(dirKey)) {
          visitedDirs.add(dirKey);
          walkDirectory(fullPath, realRoot, visitedDirs);
        }
        continue;
      }

      if (lstat.isFile()) {
        let realFilePath: string;
        try {
          realFilePath = resolveRealPath(fullPath);
        } catch {
          realFilePath = fullPath;
        }
        registerFileCandidate(fullPath, realFilePath, lstat.size, false);
      }
    }
  };

  for (const rawInput of inputs) {
    const resolvedInput = path.resolve(cwd, rawInput);
    let lstat: fs.Stats;
    try {
      lstat = fs.lstatSync(resolvedInput);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        throw new CliInputError("INPUT_NOT_FOUND", `Caminho não encontrado: "${rawInput}".`);
      }
      throw new CliInputError(
        "INPUT_READ_ERROR",
        `Não foi possível acessar "${rawInput}" (${code ?? "erro de leitura"}).`,
      );
    }

    let effectiveStat = lstat;
    let realTarget: string;
    try {
      realTarget = resolveRealPath(resolvedInput);
      if (lstat.isSymbolicLink()) {
        effectiveStat = fs.statSync(realTarget);
      }
    } catch {
      throw new CliInputError(
        "INPUT_READ_ERROR",
        `Não foi possível resolver o caminho "${rawInput}".`,
      );
    }

    if (effectiveStat.isDirectory()) {
      // Testa leitura da pasta raiz logo na entrada para falhar com código 2 se ilegível
      try {
        fs.readdirSync(resolvedInput);
      } catch {
        throw new CliInputError(
          "INPUT_READ_ERROR",
          `Sem permissão ou erro ao listar a pasta "${rawInput}".`,
        );
      }
      const visitedDirs = new Set<string>([normalizePathKey(realTarget)]);
      walkDirectory(resolvedInput, realTarget, visitedDirs);
    } else if (effectiveStat.isFile()) {
      if (lstat.isSymbolicLink()) {
        const parentReal = resolveRealPath(path.dirname(resolvedInput));
        if (!isPathInsideRoot(parentReal, realTarget)) {
          incrementFileCount();
          entries.push({
            kind: "error",
            filePath: resolvedInput,
            displayPath: toDisplayPath(resolvedInput, cwd),
            code: "SYMLINK_OUTSIDE_ROOT",
            message:
              "Link simbólico aponta para fora da pasta de origem e foi recusado por segurança.",
          });
          continue;
        }
      }
      registerFileCandidate(resolvedInput, realTarget, effectiveStat.size, true);
    } else {
      throw new CliInputError(
        "INPUT_READ_ERROR",
        `O caminho "${rawInput}" não é um arquivo regular nem um diretório.`,
      );
    }
  }

  return entries;
}

export class SafeFileReadError extends Error {
  readonly code: "FILE_TOO_LARGE" | "FILE_READ_ERROR";

  constructor(code: "FILE_TOO_LARGE" | "FILE_READ_ERROR", message: string) {
    super(message);
    this.name = "SafeFileReadError";
    this.code = code;
  }
}

/**
 * Lê um arquivo UTF-8 impondo limite rígido no descritor aberto (mitigação contra TOCTOU).
 */
export function readXmlFileSafely(filePath: string, maxFileBytes: number): string {
  let fd: number;
  try {
    fd = fs.openSync(filePath, "r");
  } catch {
    throw new SafeFileReadError("FILE_READ_ERROR", "Não foi possível abrir o arquivo para leitura.");
  }

  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) {
      throw new SafeFileReadError("FILE_READ_ERROR", "O destino não é um arquivo regular.");
    }
    if (stat.size > maxFileBytes) {
      throw new SafeFileReadError(
        "FILE_TOO_LARGE",
        `Arquivo excede o limite máximo permitido de ${formatLimitBytes(maxFileBytes)}.`,
      );
    }

    const chunks: Buffer[] = [];
    const chunkSize = 64 * 1024;
    let totalRead = 0;

    while (true) {
      const remaining = maxFileBytes - totalRead + 1;
      const toRead = Math.min(chunkSize, remaining);
      const buf = Buffer.allocUnsafe(toRead);
      const bytesRead = fs.readSync(fd, buf, 0, toRead, null);
      if (bytesRead === 0) {
        break;
      }
      totalRead += bytesRead;
      if (totalRead > maxFileBytes) {
        throw new SafeFileReadError(
          "FILE_TOO_LARGE",
          `Arquivo excede o limite máximo permitido de ${formatLimitBytes(maxFileBytes)}.`,
        );
      }
      chunks.push(bytesRead === toRead ? buf : buf.subarray(0, bytesRead));
    }

    return Buffer.concat(chunks, totalRead).toString("utf8");
  } catch (err) {
    if (err instanceof SafeFileReadError) {
      throw err;
    }
    throw new SafeFileReadError("FILE_READ_ERROR", "Erro ao ler o conteúdo do arquivo.");
  } finally {
    fs.closeSync(fd);
  }
}
