import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { REPORTED_TABLES, diffTableRecords, formatUpdatePrBody } from "./diff-tables.mjs";
import { downloadOfficialFile } from "./download.mjs";
import { readCurrentTables } from "./nfe/catalog.mjs";
import { sha256Buffer } from "./parsers.mjs";
import { OFFICIAL_WORKBOOKS } from "./sources.mjs";
import { DEFAULT_XLSX_LIMITS, readXlsxWorkbook } from "./xlsx-reader.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const IMPORT_SCRIPT = path.resolve(__dirname, "import-official-tables.mjs");

const USAGE = "Uso: update-tables.mjs [--report-file <caminho>] [--from-dir <diretorio>]";

function parseArgs(argv) {
  const options = { reportFile: null, fromDir: null };
  const names = { "--report-file": "reportFile", "--from-dir": "fromDir" };
  for (let i = 0; i < argv.length; i += 2) {
    const name = names[argv[i]];
    if (name === undefined || !argv[i + 1]) {
      throw new Error(USAGE);
    }
    options[name] = path.resolve(argv[i + 1]);
  }
  return options;
}

async function fetchWorkbooks(fromDir) {
  const results = [];
  for (const spec of OFFICIAL_WORKBOOKS) {
    const buffer =
      fromDir !== null
        ? fs.readFileSync(path.join(fromDir, spec.filename))
        : await downloadOfficialFile(spec.sourceUrl);

    if (buffer.length > DEFAULT_XLSX_LIMITS.maxArchiveBytes) {
      throw new Error(`Planilha ${spec.filename} excede limite (${buffer.length} bytes).`);
    }

    // Valida integridade OOXML/ZIP antes de considerar o arquivo válido
    const workbook = readXlsxWorkbook(buffer);
    for (const tableSpec of Object.values(spec.tables)) {
      const rows = workbook.getSheetRows(tableSpec.sheetName);
      if (rows.length < 2) {
        throw new Error(`Aba "${tableSpec.sheetName}" vazia em ${spec.filename}.`);
      }
    }

    results.push({
      spec,
      buffer,
      sourceSha256: sha256Buffer(buffer),
    });
  }
  return results;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const before = readCurrentTables();
  const downloaded = await fetchWorkbooks(options.fromDir);

  const beforeById = new Map(before.manifest.entries.map((entry) => [entry.id, entry]));
  const changedWorkbooks = [];

  for (const item of downloaded) {
    for (const [tableName, tableMeta] of Object.entries(item.spec.tables)) {
      const currentEntry = beforeById.get(tableMeta.id);
      if (!currentEntry || currentEntry.sourceSha256 !== item.sourceSha256) {
        changedWorkbooks.push({
          table: tableName,
          id: tableMeta.id,
          previousSha256: currentEntry?.sourceSha256 ?? null,
          nextSha256: item.sourceSha256,
        });
      }
    }
  }

  if (changedWorkbooks.length === 0) {
    console.log("Nenhuma mudança detectada nos sourceSha256 das fontes oficiais.");
    return;
  }

  // Salva os workbooks já baixados e verificados em diretório temporário e executa o importador
  // oficial existente com --from-dir, para evitar download duplo.
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "audita-reforma-sync-"));
  try {
    for (const item of downloaded) {
      fs.writeFileSync(path.join(tempDir, item.spec.filename), item.buffer);
    }

    execFileSync(process.execPath, [IMPORT_SCRIPT, "--from-dir", tempDir], {
      shell: false,
      stdio: "inherit",
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  const after = readCurrentTables();
  const tableDiffs = Object.fromEntries(
    REPORTED_TABLES.map((table) => [
      table,
      diffTableRecords(before.tables[table], after.tables[table]),
    ]),
  );

  const reportMarkdown = formatUpdatePrBody({
    beforeManifest: before.manifest,
    afterManifest: after.manifest,
    tableDiffs,
  });

  if (options.reportFile) {
    fs.mkdirSync(path.dirname(options.reportFile), { recursive: true });
    fs.writeFileSync(options.reportFile, reportMarkdown, "utf8");
  } else {
    console.log(reportMarkdown);
  }
}

await main();
