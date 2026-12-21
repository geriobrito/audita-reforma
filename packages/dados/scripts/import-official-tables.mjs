import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  parseClassTribRows,
  parseCredPresRows,
  parseCstRows,
  sha256Buffer,
  sha256Canonical,
} from "./parsers.mjs";
import { ALLOWED_SOURCE_ORIGIN, OFFICIAL_WORKBOOKS } from "./sources.mjs";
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

function assertOfficialUrl(url) {
  if (!url.startsWith(ALLOWED_SOURCE_ORIGIN)) {
    throw new Error(`URL fora da origem oficial permitida (${ALLOWED_SOURCE_ORIGIN}): ${url}`);
  }
}

async function downloadOfficialFile(sourceUrl) {
  assertOfficialUrl(sourceUrl);

  try {
    const response = await fetch(sourceUrl, {
      headers: {
        Cookie: "AspxAutoDetectCookieSupport=1",
        "User-Agent": "audita-reforma-importer/0.1",
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao baixar ${sourceUrl}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (fetchError) {
    const causeCode = fetchError?.cause?.code;
    if (causeCode !== "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" && causeCode !== "SELF_SIGNED_CERT_IN_CHAIN") {
      throw fetchError;
    }

    // Fallback seguro sem shell: utiliza o trust store TLS do sistema operacional
    // (que inclui a cadeia AC-Raiz ICP-Brasil usada pelo Portal Nacional da NF-e),
    // mantendo verificação TLS estrita (nunca usa -k/--insecure).
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "audita-reforma-dados-"));
    const tempFile = path.join(tempDir, "workbook.xlsx");
    try {
      execFileSync(
        "curl",
        [
          "-fsSL",
          "--max-time",
          "30",
          "-H",
          "Cookie: AspxAutoDetectCookieSupport=1",
          "-o",
          tempFile,
          sourceUrl,
        ],
        { shell: false, stdio: "pipe" },
      );
      return fs.readFileSync(tempFile);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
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

  const classTribSpec = OFFICIAL_WORKBOOKS.find((item) => item.key === "classTribWorkbook");
  const credPresSpec = OFFICIAL_WORKBOOKS.find((item) => item.key === "credPresWorkbook");

  if (!classTribSpec || !credPresSpec) {
    throw new Error("Catálogo de fontes oficiais incompleto.");
  }

  const classTribBuffer = await loadWorkbookBuffer(classTribSpec, options.fromDir);
  const credPresBuffer = await loadWorkbookBuffer(credPresSpec, options.fromDir);

  if (classTribBuffer.length > DEFAULT_XLSX_LIMITS.maxArchiveBytes) {
    throw new Error(`Planilha cClassTrib excede limite de tamanho (${classTribBuffer.length} bytes).`);
  }
  if (credPresBuffer.length > DEFAULT_XLSX_LIMITS.maxArchiveBytes) {
    throw new Error(`Planilha cCredPres excede limite de tamanho (${credPresBuffer.length} bytes).`);
  }

  const classTribSourceSha256 = sha256Buffer(classTribBuffer);
  const credPresSourceSha256 = sha256Buffer(credPresBuffer);

  const classTribWorkbook = readXlsxWorkbook(classTribBuffer);
  const credPresWorkbook = readXlsxWorkbook(credPresBuffer);

  const cstMeta = classTribSpec.tables.cst;
  const cClassMeta = classTribSpec.tables.cClassTrib;
  const cCredMeta = credPresSpec.tables.cCredPres;

  const cstRows = classTribWorkbook.getSheetRows(cstMeta.sheetName);
  const cClassRows = classTribWorkbook.getSheetRows(cClassMeta.sheetName);
  const cCredRows = credPresWorkbook.getSheetRows(cCredMeta.sheetName);

  const csts = parseCstRows(cstRows, cstMeta.id);
  const cstByCode = new Map(csts.map((entry) => [entry.code, entry]));
  const classTribs = parseClassTribRows(cClassRows, cstByCode, cClassMeta.id);
  const credPres = parseCredPresRows(cCredRows, cCredMeta.id);

  const manifest = {
    schemaVersion: 2,
    entries: [
      {
        id: cstMeta.id,
        table: "cst",
        source: classTribSpec.source,
        sourceUrl: classTribSpec.sourceUrl,
        documentVersion: classTribSpec.documentVersion,
        publishedAt: classTribSpec.publishedAt,
        collectedAt: effectiveCollectedAt,
        filename: classTribSpec.filename,
        sheetName: cstMeta.sheetName,
        sizeBytes: classTribBuffer.length,
        sourceSha256: classTribSourceSha256,
        datasetSha256: sha256Canonical(csts),
        recordCount: csts.length,
      },
      {
        id: cClassMeta.id,
        table: "cClassTrib",
        source: classTribSpec.source,
        sourceUrl: classTribSpec.sourceUrl,
        documentVersion: classTribSpec.documentVersion,
        publishedAt: classTribSpec.publishedAt,
        collectedAt: effectiveCollectedAt,
        filename: classTribSpec.filename,
        sheetName: cClassMeta.sheetName,
        sizeBytes: classTribBuffer.length,
        sourceSha256: classTribSourceSha256,
        datasetSha256: sha256Canonical(classTribs),
        recordCount: classTribs.length,
      },
      {
        id: cCredMeta.id,
        table: "cCredPres",
        source: credPresSpec.source,
        sourceUrl: credPresSpec.sourceUrl,
        documentVersion: credPresSpec.documentVersion,
        publishedAt: credPresSpec.publishedAt,
        collectedAt: effectiveCollectedAt,
        filename: credPresSpec.filename,
        sheetName: cCredMeta.sheetName,
        sizeBytes: credPresBuffer.length,
        sourceSha256: credPresSourceSha256,
        datasetSha256: sha256Canonical(credPres),
        recordCount: credPres.length,
      },
    ],
  };

  const generatedFiles = new Map([
    [
      path.join(GENERATED_DIR, "manifest.ts"),
      renderGeneratedFile(
        "Manifesto oficial versionado — IBS/CBS",
        ['import type { DataManifest } from "../types.js";'],
        "DATA_MANIFEST",
        "DataManifest",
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
      `Verificação OK: ${csts.length} CSTs, ${classTribs.length} cClassTribs e ${credPres.length} cCredPres conferem byte a byte com as fontes oficiais.`,
    );
    return;
  }

  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  for (const [filePath, content] of generatedFiles.entries()) {
    fs.writeFileSync(filePath, content, "utf8");
  }

  console.log(
    `Importação concluída: ${csts.length} CSTs, ${classTribs.length} cClassTribs (${classTribSpec.documentVersion}) e ${credPres.length} cCredPres (${credPresSpec.documentVersion}).`,
  );
  console.log(`  cClassTrib.xlsx SHA-256: ${classTribSourceSha256}`);
  console.log(`  cCredPres.xlsx  SHA-256: ${credPresSourceSha256}`);
}

await main();
