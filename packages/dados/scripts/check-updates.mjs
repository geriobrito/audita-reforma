import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { REPORTED_TABLES, diffTableRecords, formatUpdatePrBody } from "./diff-tables.mjs";
import { downloadOfficialFile } from "./download.mjs";
import { sha256Buffer } from "./parsers.mjs";
import { OFFICIAL_WORKBOOKS } from "./sources.mjs";
import { DEFAULT_XLSX_LIMITS, readXlsxWorkbook } from "./xlsx-reader.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GENERATED_DIR = path.resolve(__dirname, "../src/generated");
const IMPORT_SCRIPT = path.resolve(__dirname, "import-official-tables.mjs");

function parseArgs(argv) {
  let mode = "check-only";
  let reportFile = null;
  let fromDir = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check-only") {
      mode = "check-only";
    } else if (arg === "--apply") {
      mode = "apply";
    } else if (arg === "--report-file") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error("Uso: --report-file <caminho>");
      }
      reportFile = path.resolve(next);
      i += 1;
    } else if (arg === "--from-dir") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error("Uso: --from-dir <diretorio>");
      }
      fromDir = path.resolve(next);
      i += 1;
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }

  return { mode, reportFile, fromDir };
}

function readGeneratedJson(filename) {
  const fullPath = path.join(GENERATED_DIR, filename);
  const content = fs.readFileSync(fullPath, "utf8");
  const match = /=\s*([[{][\s\S]*);\s*$/.exec(content);
  if (!match) {
    throw new Error(`Não foi possível extrair JSON do arquivo gerado: ${fullPath}`);
  }
  return JSON.parse(match[1]);
}

function readCurrentSnapshot() {
  return {
    manifest: readGeneratedJson("manifest.ts"),
    tables: {
      cst: readGeneratedJson("cst.ts"),
      cClassTrib: readGeneratedJson("cclasstrib.ts"),
      cCredPres: readGeneratedJson("ccredpres.ts"),
      pCBS: readGeneratedJson("cbs-rates.ts"),
      pRedutor: readGeneratedJson("gov-purchase-reductions.ts"),
    },
  };
}

function writeGithubOutput(entries) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) {
    return;
  }
  const lines = Object.entries(entries).map(([key, value]) => `${key}=${value}`);
  fs.appendFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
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
  const before = readCurrentSnapshot();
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
    writeGithubOutput({ changed: "false" });
    console.log("Nenhuma mudança detectada nos sourceSha256 das fontes oficiais.");
    return;
  }

  if (options.mode === "check-only") {
    writeGithubOutput({
      changed: "true",
      changed_tables: changedWorkbooks.map((item) => item.table).join(","),
    });
    console.log(
      `Mudança detectada em ${changedWorkbooks.length} tabela(s): ${changedWorkbooks.map((item) => item.table).join(", ")}.`,
    );
    return;
  }

  // Modo --apply: salva os workbooks já baixados e verificados em diretório temporário
  // e executa o importador oficial existente com --from-dir para evitar download duplo.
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

  const after = readCurrentSnapshot();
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

  writeGithubOutput({
    changed: "true",
    changed_tables: changedWorkbooks.map((item) => item.table).join(","),
  });
}

await main();
