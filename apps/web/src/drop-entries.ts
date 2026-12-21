import { browserFileToWebInput } from "./web-batch";
import type { WebInputFile } from "./web-batch";

const MAX_DROP_DEPTH = 16;
const MAX_DROP_ENTRIES = 10_000;

function readFileEntry(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    entry.file(resolve, reject);
  });
}

function readAllDirectoryEntries(
  reader: FileSystemDirectoryReader,
): Promise<readonly FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const collected: FileSystemEntry[] = [];
    const readBatch = () => {
      reader.readEntries((batch) => {
        if (batch.length === 0) {
          resolve(collected);
          return;
        }
        collected.push(...batch);
        readBatch();
      }, reject);
    };
    readBatch();
  });
}

async function collectFromEntry(
  entry: FileSystemEntry,
  prefix: string,
  depth: number,
  out: WebInputFile[],
): Promise<void> {
  if (depth > MAX_DROP_DEPTH || out.length >= MAX_DROP_ENTRIES) {
    return;
  }

  const currentPath = prefix ? `${prefix}/${entry.name}` : entry.name;

  if (entry.isFile) {
    try {
      const file = await readFileEntry(entry as FileSystemFileEntry);
      out.push(browserFileToWebInput(file, currentPath));
    } catch {
      // Ignora entrada inacessível no DataTransfer
    }
    return;
  }

  if (entry.isDirectory) {
    try {
      const children = await readAllDirectoryEntries(
        (entry as FileSystemDirectoryEntry).createReader(),
      );
      for (const child of children) {
        await collectFromEntry(child, currentPath, depth + 1, out);
        if (out.length >= MAX_DROP_ENTRIES) {
          break;
        }
      }
    } catch {
      // Ignora diretório inacessível
    }
  }
}

/**
 * Extrai arquivos (e pastas recursivas, quando o navegador suportar `webkitGetAsEntry`)
 * de um evento de arrastar e soltar.
 */
export async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<{
  readonly files: readonly WebInputFile[];
  readonly fromDirectory: boolean;
}> {
  const items = Array.from(dataTransfer.items ?? []);
  const entries: FileSystemEntry[] = [];

  for (const item of items) {
    if (item.kind === "file" && typeof item.webkitGetAsEntry === "function") {
      const entry = item.webkitGetAsEntry();
      if (entry) {
        entries.push(entry);
      }
    }
  }

  if (entries.length > 0) {
    const hasDirectory = entries.some((entry) => entry.isDirectory);
    const collected: WebInputFile[] = [];
    for (const entry of entries) {
      await collectFromEntry(entry, "", 0, collected);
    }
    return { files: collected, fromDirectory: hasDirectory };
  }

  const fallbackFiles = Array.from(dataTransfer.files ?? []).map((file) =>
    browserFileToWebInput(file),
  );
  return { files: fallbackFiles, fromDirectory: false };
}
