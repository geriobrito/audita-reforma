import { diffTableRecords } from "../diff-tables.mjs";
import {
  parseCbsRateRows,
  parseClassTribRows,
  parseCredPresRows,
  parseCstRows,
  parseGovPurchaseReductionRows,
} from "../parsers.mjs";
import { toPlainTitle } from "../robot/text.mjs";
import { readXlsxWorkbook } from "../xlsx-reader.mjs";
import { formatCode } from "./text.mjs";

const MAX_LISTED_CODES = 12;
const MAX_LISTED_FIELDS = 4;
const MAX_LISTED_SHEETS = 12;
const MAX_VALUE_LENGTH = 60;

/** Leitura de cada tabela importada pelo pacote. O cClassTrib depende dos CST já lidos. */
const TABLE_READERS = {
  cst: (rows) => parseCstRows(rows, ""),
  cClassTrib: (rows, csts) => parseClassTribRows(rows, new Map(csts.map((item) => [item.code, item])), ""),
  cCredPres: (rows) => parseCredPresRows(rows, ""),
  pCBS: (rows) => parseCbsRateRows(rows, ""),
  pRedutor: (rows) => parseGovPurchaseReductionRows(rows, ""),
};

const recordKey = (record) => record.code ?? String(record.year);
const withoutSource = (records) => records.map((record) => ({ ...record, sourceId: "" }));

function tryRead(read) {
  try {
    return read();
  } catch {
    return null;
  }
}

/** É a mesma tabela se a leitura funcionar e pelo menos metade dos códigos atuais continuar nela. */
function isSameTable(records, currentRecords) {
  const keys = new Set(records.map(recordKey));
  const kept = currentRecords.filter((record) => keys.has(recordKey(record))).length;
  return kept > 0 && kept * 2 >= currentRecords.length;
}

/** Procura a tabela em todas as abas, porque o nome da aba costuma trazer a data e mudar. */
function findTable(sheets, table, currentRecords, csts) {
  const found = sheets.flatMap(({ name, rows }) => {
    const records = tryRead(() => TABLE_READERS[table](rows, csts));
    return records !== null && isSameTable(records, currentRecords) ? [{ sheetName: name, records }] : [];
  });
  // Com mais de uma aba da mesma tabela, vale a de nome mais recente ("… 2026-12-01").
  return found.sort((a, b) => a.sheetName.localeCompare(b.sheetName)).at(-1) ?? null;
}

/**
 * Abre a planilha e a compara com as tabelas importadas hoje. Devolve só texto e contagens: nada do
 * arquivo entra no pacote por aqui.
 */
export function inspectWorkbook(content, currentTables) {
  const sheets = tryRead(() => {
    const workbook = readXlsxWorkbook(content);
    return workbook.sheetNames.map((name) => ({ name, rows: tryRead(() => workbook.getSheetRows(name)) ?? [] }));
  });
  if (sheets === null || sheets.length === 0) {
    return { sheets: [], tables: [] };
  }

  const tables = [];
  let csts = currentTables.cst;
  for (const table of Object.keys(TABLE_READERS)) {
    const found = findTable(sheets, table, currentTables[table], csts);
    if (found === null) {
      continue;
    }
    if (table === "cst") {
      csts = found.records;
    }
    tables.push({
      table,
      sheetName: found.sheetName,
      recordCount: found.records.length,
      diff: diffTableRecords(withoutSource(currentTables[table]), found.records),
    });
  }
  return { sheets: sheets.map(({ name, rows }) => ({ name, rowCount: rows.length })), tables };
}

function formatValue(value) {
  if (value === null || value === undefined) {
    return "vazio";
  }
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return formatCode(text, MAX_VALUE_LENGTH);
}

function formatCodes(label, items, format) {
  if (items.length === 0) {
    return [];
  }
  const rest = items.length - MAX_LISTED_CODES;
  return [
    `  - ${label}:`,
    ...items.slice(0, MAX_LISTED_CODES).map((item) => `    - ${format(item)}`),
    ...(rest > 0 ? [`    - e mais ${rest}`] : []),
  ];
}

/** Texto longo que só muda depois do corte não cabe no aviso: basta dizer que mudou. */
function formatField({ path, before, after }) {
  const [from, to] = [before, after].map(formatValue);
  return from === to
    ? { hasValues: false, text: `\`${path}\` com o texto alterado` }
    : { hasValues: true, text: `\`${path}\` de ${from} para ${to}` };
}

function formatChangedCode({ code, label, fields }) {
  const formatted = fields.map(formatField);
  const shown = [
    ...formatted.filter(({ hasValues }) => hasValues),
    ...formatted.filter(({ hasValues }) => !hasValues),
  ]
    .slice(0, MAX_LISTED_FIELDS)
    .map(({ text }) => text);
  const rest = fields.length - shown.length;
  const more = rest > 0 ? ` e mais ${rest} campo(s)` : "";
  return `\`${code}\` (${toPlainTitle(label, MAX_VALUE_LENGTH)}): ${shown.join("; ")}${more}`;
}

/** O que mudou em relação às tabelas do pacote, ou a informação clara de que não foi reconhecido. */
export function formatInspection({ sheets, tables }) {
  if (sheets.length === 0) {
    return [
      "- **O que mudou:** o robô não reconheceu o formato do arquivo. Abra-o e compare com a versão anterior.",
    ];
  }
  const names = sheets
    .slice(0, MAX_LISTED_SHEETS)
    .map(({ name, rowCount }) => `${formatCode(name)} (${rowCount} linhas)`);
  const rest = sheets.length - names.length;
  const sheetLine = `- **Abas:** ${names.join(", ")}${rest > 0 ? ` e mais ${rest}` : ""}`;
  if (tables.length === 0) {
    return [
      sheetLine,
      "- **O que mudou:** o robô não reconheceu nenhuma das tabelas importadas pelo pacote. Abra o arquivo e compare com a versão anterior.",
    ];
  }
  return [
    sheetLine,
    ...tables.flatMap(({ table, sheetName, recordCount, diff }) => {
      const { added, removed, changed } = diff;
      const summary = diff.hasChanges
        ? `${added.length} incluídos, ${removed.length} retirados e ${changed.length} alterados`
        : "nenhum código mudou";
      const describe = ({ code, label }) => `\`${code}\` (${toPlainTitle(label, MAX_VALUE_LENGTH)})`;
      return [
        `- **Tabela \`${table}\`**, aba ${formatCode(sheetName)}, ${recordCount} registros: ${summary}`,
        ...formatCodes("Incluídos", added, describe),
        ...formatCodes("Retirados", removed, describe),
        ...formatCodes("Alterados", changed, formatChangedCode),
      ];
    }),
  ];
}
