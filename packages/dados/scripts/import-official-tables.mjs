import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { downloadOfficialFile } from "./download.mjs";
import {
  parseCbsRateRows,
  parseClassTribRows,
  parseCredPresRows,
  parseCstRows,
  parseGovPurchaseReductionRows,
  sha256Buffer,
  sha256Canonical,
} from "./parsers.mjs";
import { OFFICIAL_WORKBOOKS } from "./sources.mjs";
import { DEFAULT_XLSX_LIMITS, readXlsxWorkbook } from "./xlsx-reader.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GENERATED_DIR = path.resolve(__dirname, "../src/generated");

function parseArgs(argv) {
  let verify = false;
  let fromDir = null;
  let collectedAt = new Date().toISOString().slice(0, 10);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--verify") {
      verify = true;
    } else if (arg === "--from-dir") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error("Uso: --from-dir <diretorio>");
      }
      fromDir = path.resolve(next);
      i += 1;
    } else if (arg === "--collected-at") {
      const next = argv[i + 1];
      if (!next || !/^\d{4}-\d{2}-\d{2}$/.test(next)) {
        throw new Error("Uso: --collected-at YYYY-MM-DD");
      }
      collectedAt = next;
      i += 1;
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }

  return { verify, fromDir, collectedAt };
}

async function loadWorkbookBuffer(workbookSpec, fromDir) {
  if (fromDir !== null) {
    const localPath = path.join(fromDir, workbookSpec.filename);
    if (!fs.existsSync(localPath)) {
      throw new Error(`Arquivo esperado não encontrado em --from-dir: ${localPath}`);
    }
    return fs.readFileSync(localPath);
  }

  return downloadOfficialFile(workbookSpec.sourceUrl);
}

/** Baixa (ou lê) uma planilha do catálogo, confere o tamanho e abre o arquivo. */
async function loadWorkbook(key, fromDir) {
  const spec = OFFICIAL_WORKBOOKS.find((item) => item.key === key);
  if (!spec) {
    throw new Error(`Catálogo de fontes oficiais incompleto: ${key}.`);
  }
  const buffer = await loadWorkbookBuffer(spec, fromDir);
  if (buffer.length > DEFAULT_XLSX_LIMITS.maxArchiveBytes) {
    throw new Error(`Planilha ${spec.filename} excede limite de tamanho (${buffer.length} bytes).`);
  }
  return {
    spec,
    sizeBytes: buffer.length,
    sourceSha256: sha256Buffer(buffer),
    workbook: readXlsxWorkbook(buffer),
  };
}

/** Linhas da aba e identificador da tabela, na ordem em que os parsers os recebem. */
function readTable({ spec, workbook }, table) {
  const { id, sheetName } = spec.tables[table];
  return [workbook.getSheetRows(sheetName), id];
}

function buildManifestEntry({ spec, sizeBytes, sourceSha256 }, table, records, collectedAt) {
  const { id, sheetName } = spec.tables[table];
  return {
    id,
    table,
    source: spec.source,
    sourceUrl: spec.sourceUrl,
    documentVersion: spec.documentVersion,
    publishedAt: spec.publishedAt,
    collectedAt,
    filename: spec.filename,
    sheetName,
    sizeBytes,
    sourceSha256,
    datasetSha256: sha256Canonical(records),
    recordCount: records.length,
  };
}

function renderGeneratedFile(headerComment, imports, exportName, typeAnnotation, value) {
  return [
    `// ${headerComment}`,
    "// Arquivo gerado por packages/dados/scripts/import-official-tables.mjs — não editar manualmente.",
    ...imports,
    "",
    `export const ${exportName}: ${typeAnnotation} = ${JSON.stringify(value, null, 2)};`,
    "",
  ].join("\n");
}

function readExistingCollectedAt(manifestPath, fallbackDate) {
  if (!fs.existsSync(manifestPath)) {
    return fallbackDate;
  }
  const content = fs.readFileSync(manifestPath, "utf8");
  const match = /"collectedAt":\s*"(\d{4}-\d{2}-\d{2})"/.exec(content);
  return match ? match[1] : fallbackDate;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const manifestPath = path.join(GENERATED_DIR, "manifest.ts");
  const effectiveCollectedAt = options.verify
    ? readExistingCollectedAt(manifestPath, options.collectedAt)
    : options.collectedAt;

  const classTrib = await loadWorkbook("classTribWorkbook", options.fromDir);
  const credPresBook = await loadWorkbook("credPresWorkbook", options.fromDir);
  const cbsRateBook = await loadWorkbook("cbsRateWorkbook", options.fromDir);
  const govReductionBook = await loadWorkbook("govReductionWorkbook", options.fromDir);
  const classTribSpec = classTrib.spec;
  const credPresSpec = credPresBook.spec;
  const cbsRateSpec = cbsRateBook.spec;
  const govReductionSpec = govReductionBook.spec;

  const csts = parseCstRows(...readTable(classTrib, "cst"));
  const cstByCode = new Map(csts.map((entry) => [entry.code, entry]));
  const [classTribRows, classTribId] = readTable(classTrib, "cClassTrib");
  const classTribs = parseClassTribRows(classTribRows, cstByCode, classTribId);
  const credPres = parseCredPresRows(...readTable(credPresBook, "cCredPres"));
  const cbsRates = parseCbsRateRows(...readTable(cbsRateBook, "pCBS"));
  const govReductions = parseGovPurchaseReductionRows(...readTable(govReductionBook, "pRedutor"));

  const manifest = {
    schemaVersion: 2,
    entries: [
      buildManifestEntry(classTrib, "cst", csts, effectiveCollectedAt),
      buildManifestEntry(classTrib, "cClassTrib", classTribs, effectiveCollectedAt),
      buildManifestEntry(credPresBook, "cCredPres", credPres, effectiveCollectedAt),
      buildManifestEntry(cbsRateBook, "pCBS", cbsRates, effectiveCollectedAt),
      buildManifestEntry(govReductionBook, "pRedutor", govReductions, effectiveCollectedAt),
    ],
  };

  const generatedFiles = new Map([
    [
      path.join(GENERATED_DIR, "manifest.ts"),
      renderGeneratedFile(
        "Manifesto oficial versionado — IBS/CBS",
        ['import type { TableManifest } from "../types.js";'],
        "DATA_MANIFEST",
        "TableManifest",
        manifest,
      ),
    ],
    [
      path.join(GENERATED_DIR, "cst.ts"),
      renderGeneratedFile(
        `Tabela CST IBS/CBS — ${classTribSpec.documentVersion}`,
        ['import type { CstEntry } from "../types.js";'],
        "CST_ENTRIES",
        "readonly CstEntry[]",
        csts,
      ),
    ],
    [
      path.join(GENERATED_DIR, "cclasstrib.ts"),
      renderGeneratedFile(
        `Tabela cClassTrib IBS/CBS — ${classTribSpec.documentVersion}`,
        ['import type { ClassTribEntry } from "../types.js";'],
        "CLASS_TRIB_ENTRIES",
        "readonly ClassTribEntry[]",
        classTribs,
      ),
    ],
    [
      path.join(GENERATED_DIR, "ccredpres.ts"),
      renderGeneratedFile(
        `Tabela cCredPres IBS/CBS — ${credPresSpec.documentVersion}`,
        ['import type { CredPresEntry } from "../types.js";'],
        "CRED_PRES_ENTRIES",
        "readonly CredPresEntry[]",
        credPres,
      ),
    ],
    [
      path.join(GENERATED_DIR, "cbs-rates.ts"),
      renderGeneratedFile(
        `Tabela de alíquotas da CBS — ${cbsRateSpec.documentVersion}`,
        ['import type { CbsRateEntry } from "../types.js";'],
        "CBS_RATE_ENTRIES",
        "readonly CbsRateEntry[]",
        cbsRates,
      ),
    ],
    [
      path.join(GENERATED_DIR, "gov-purchase-reductions.ts"),
      renderGeneratedFile(
        `Tabela do redutor de compras governamentais da CBS — ${govReductionSpec.documentVersion}`,
        ['import type { GovPurchaseReductionEntry } from "../types.js";'],
        "GOV_PURCHASE_REDUCTION_ENTRIES",
        "readonly GovPurchaseReductionEntry[]",
        govReductions,
      ),
    ],
  ]);

  if (options.verify) {
    let mismatches = 0;
    for (const [filePath, expectedContent] of generatedFiles.entries()) {
      if (!fs.existsSync(filePath)) {
        console.error(`Arquivo gerado ausente: ${filePath}`);
        mismatches += 1;
        continue;
      }
      const currentContent = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
      if (currentContent !== expectedContent) {
        console.error(`Divergência detectada em: ${filePath}`);
        mismatches += 1;
      }
    }

    if (mismatches > 0) {
      console.error(`Verificação falhou: ${mismatches} arquivo(s) divergem das fontes oficiais.`);
      process.exitCode = 1;
      return;
    }

    console.log(
      `Verificação OK: ${csts.length} CSTs, ${classTribs.length} cClassTribs, ${credPres.length} cCredPres, ${cbsRates.length} anos de alíquota da CBS e ${govReductions.length} de redutor de compra governamental conferem byte a byte com as fontes oficiais.`,
    );
    return;
  }

  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  for (const [filePath, content] of generatedFiles.entries()) {
    fs.writeFileSync(filePath, content, "utf8");
  }

  console.log(
    `Importação concluída: ${csts.length} CSTs, ${classTribs.length} cClassTribs (${classTribSpec.documentVersion}), ${credPres.length} cCredPres (${credPresSpec.documentVersion}), ${cbsRates.length} anos de alíquota da CBS (${cbsRateSpec.documentVersion}) e ${govReductions.length} de redutor de compra governamental (${govReductionSpec.documentVersion}).`,
  );
  for (const { spec, sourceSha256 } of [
    classTrib,
    credPresBook,
    cbsRateBook,
    govReductionBook,
  ]) {
    console.log(`  ${spec.filename} SHA-256: ${sourceSha256}`);
  }
}

await main();
