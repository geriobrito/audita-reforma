import fs from "node:fs";
import path from "node:path";
import { CliInputError } from "./scanner.js";

function writeParts(filePath: string, flags: "w" | "wx", parts: Iterable<string>): void {
  const descriptor = fs.openSync(filePath, flags);
  try {
    for (const part of parts) {
      fs.writeFileSync(descriptor, part, "utf8");
    }
  } finally {
    fs.closeSync(descriptor);
  }
}

/**
 * Grava o relatório em partes e devolve o caminho final. Um arquivo comum só é trocado depois de
 * tudo gravado com sucesso: se faltar espaço no meio, o relatório anterior continua intacto.
 */
export function writeOutputFile(outputPath: string, parts: Iterable<string>, cwd: string): string {
  const resolved = path.resolve(cwd, outputPath);
  const existing = fs.statSync(resolved, { throwIfNoEntry: false });
  if (existing?.isDirectory()) {
    throw new CliInputError(
      "INPUT_READ_ERROR",
      `O caminho de saída "${outputPath}" aponta para um diretório existente; informe um nome de arquivo.`,
    );
  }
  fs.mkdirSync(path.dirname(resolved), { recursive: true });

  // Dispositivo ou pipe (ex.: /dev/stdout) não pode ser trocado por outro arquivo.
  if (existing && !existing.isFile()) {
    writeParts(resolved, "w", parts);
    return resolved;
  }

  // Com link simbólico, troca o arquivo apontado, e não o link.
  const target = existing ? fs.realpathSync(resolved) : resolved;
  const temporary = `${target}.${process.pid}.parcial`;
  try {
    writeParts(temporary, "wx", parts);
    fs.renameSync(temporary, target);
  } catch (err) {
    // EEXIST: o temporário não é desta execução e não deve ser apagado.
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") {
      fs.rmSync(temporary, { force: true });
    }
    throw err;
  }
  return resolved;
}
