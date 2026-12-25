import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OFFICIAL_WORKBOOKS } from "../sources.mjs";
import { parseContentId } from "./portal.mjs";

export const GENERATED_DIR = fileURLToPath(new URL("../../src/generated/", import.meta.url));

export function readGeneratedJson(filename) {
  const fullPath = path.join(GENERATED_DIR, filename);
  const match = /=\s*([[{][\s\S]*);\s*$/.exec(fs.readFileSync(fullPath, "utf8"));
  if (match === null) {
    throw new Error(`Não foi possível extrair JSON do arquivo gerado: ${fullPath}`);
  }
  return JSON.parse(match[1]);
}

/** Manifesto e tabelas importados hoje no pacote. */
export function readCurrentTables() {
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

/** Planilhas do catálogo, com o identificador no Portal e o hash da última importação. */
export function readCatalog() {
  const { manifest, tables } = readCurrentTables();
  const workbooks = OFFICIAL_WORKBOOKS.map((workbook) => {
    const tableIds = new Set(Object.values(workbook.tables).map(({ id }) => id));
    const entry = manifest.entries.find(({ id }) => tableIds.has(id));
    return {
      ...workbook,
      id: parseContentId(workbook.sourceUrl),
      sha256: entry?.sourceSha256 ?? null,
      size: entry?.sizeBytes ?? null,
    };
  });
  return { workbooks, tables };
}
