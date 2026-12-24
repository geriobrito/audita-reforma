import { createHash } from "node:crypto";

function normalizeForCanonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeForCanonicalJson(item));
  }
  const sortedKeys = Object.keys(value).sort();
  const normalized = {};
  for (const key of sortedKeys) {
    if (value[key] !== undefined) {
      normalized[key] = normalizeForCanonicalJson(value[key]);
    }
  }
  return normalized;
}

export function canonicalStringify(value) {
  return JSON.stringify(normalizeForCanonicalJson(value));
}

export function sha256Buffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function sha256Canonical(value) {
  return createHash("sha256").update(canonicalStringify(value), "utf8").digest("hex");
}

function rawCell(row, col) {
  return row[col]?.value ?? "";
}

function preserveOptionalText(row, col) {
  const value = rawCell(row, col);
  return value.trim().length === 0 ? null : value;
}

function preserveRequiredText(row, col, context) {
  const value = rawCell(row, col);
  if (value.trim().length === 0) {
    throw new Error(`Campo obrigatório vazio na coluna ${col} (${context}).`);
  }
  return value;
}

function parseBitFlag(row, col, context) {
  const trimmed = rawCell(row, col).trim();
  if (trimmed === "1") {
    return true;
  }
  if (trimmed === "0" || trimmed === "") {
    return false;
  }
  throw new Error(`Indicador booleano inválido "${trimmed}" na coluna ${col} (${context}).`);
}

function parseOptionalBitFlag(row, col, context) {
  const trimmed = rawCell(row, col).trim();
  if (trimmed === "") {
    return null;
  }
  if (trimmed === "1") {
    return true;
  }
  if (trimmed === "0") {
    return false;
  }
  throw new Error(`Indicador booleano opcional inválido "${trimmed}" na coluna ${col} (${context}).`);
}

function parseOptionalInteger(row, col, context) {
  const trimmed = rawCell(row, col).trim();
  if (trimmed === "") {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Inteiro inválido "${trimmed}" na coluna ${col} (${context}).`);
  }
  return Number.parseInt(trimmed, 10);
}

/**
 * Converte data serial do Excel (base 1899-12-30 UTC) ou texto ISO/BR para YYYY-MM-DD.
 */
export function parseExcelDate(rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (trimmed === "") {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const serial = Math.trunc(Number(trimmed));
    const epochUtcMs = Date.UTC(1899, 11, 30);
    const date = new Date(epochUtcMs + serial * 86_400_000);
    const year = String(date.getUTCFullYear()).padStart(4, "0");
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  throw new Error(`Formato de data não reconhecido na planilha: "${trimmed}"`);
}

/**
 * Converte percentual (0 a 100, com até 2 casas decimais) em pontos-base inteiros (0 a 10000)
 * usando manipulação estritamente decimal (sem aritmética de ponto flutuante).
 */
export function parsePercentToBps(rawValue, context = "percentual") {
  const trimmed = String(rawValue ?? "")
    .trim()
    .replace(",", ".");
  if (trimmed === "") {
    return 0;
  }
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) {
    throw new Error(`Percentual inválido "${trimmed}" em ${context}.`);
  }
  const intPart = Number.parseInt(match[1], 10);
  const fracRaw = (match[2] ?? "").replace(/0+$/, "");
  if (fracRaw.length > 2) {
    throw new Error(`Percentual com mais de 2 casas decimais "${trimmed}" em ${context}.`);
  }
  const fracPart = Number.parseInt(fracRaw.padEnd(2, "0"), 10);
  const bps = intPart * 100 + fracPart;
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    throw new Error(`Percentual fora do intervalo 0..100% ("${trimmed}") em ${context}.`);
  }
  return bps;
}

/**
 * Normaliza célula numérica de fração percentual do Excel (ex.: "7.0000000000000007E-2" -> 700 bps,
 * "7.4999999999999997E-2" -> 750 bps). Retorna null se a célula for texto/fórmula ou vazia.
 */
export function parseExcelFractionCellToBps(cell, context = "alíquota fixa") {
  if (!cell) {
    return null;
  }
  if (cell.type === "s" || cell.type === "inlineStr") {
    return null;
  }
  const trimmed = cell.value.trim();
  if (trimmed === "") {
    return null;
  }
  if (!/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    return null;
  }
  const numericFraction = Number(trimmed);
  if (!Number.isFinite(numericFraction) || numericFraction < 0 || numericFraction > 1) {
    throw new Error(`Fração numérica fora do intervalo 0..1 ("${trimmed}") em ${context}.`);
  }
  const scaled = numericFraction * 10_000;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new Error(`Alíquota numérica não exata em pontos-base ("${trimmed}") em ${context}.`);
  }
  return rounded;
}

const PENDING_RATE_TEXT = "aguarda legislação";

/**
 * Tabelas da CBS com uma linha por ano (colunas A a D: ano, percentual, base legal e data de
 * atualização). O ano que a tabela traz sem número ("aguarda legislação") fica com `bps: null`;
 * qualquer outro formato interrompe a importação.
 */
function parseYearlyCbsRows(rows, { tableName, headers }) {
  const columns = ["A", "B", "C", "D"];
  const headerIndex = rows.findIndex((row) =>
    columns.every((col, index) => rawCell(row, col).trim() === headers[index]),
  );
  if (headerIndex === -1) {
    throw new Error(`Cabeçalho "${headers.join(" | ")}" não encontrado na ${tableName}.`);
  }

  const entries = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const filledColumns = Object.keys(row).filter((col) => rawCell(row, col).trim() !== "");
    if (filledColumns.length === 0) {
      continue;
    }
    const year = rawCell(row, "A").trim();
    if (!/^20\d{2}$/.test(year)) {
      throw new Error(`Ano inválido na ${tableName}: "${year}"`);
    }
    const ctx = `${tableName}, ${year}`;
    if (filledColumns.some((col) => !columns.includes(col))) {
      throw new Error(`Coluna inesperada (${ctx}).`);
    }
    if (entries.some((entry) => entry.year === Number(year))) {
      throw new Error(`Ano repetido na ${tableName}: ${year}`);
    }
    const text = preserveRequiredText(row, "B", ctx);
    const bps = parseExcelFractionCellToBps(row.B, ctx);
    if (bps === null && text.trim().toLowerCase() !== PENDING_RATE_TEXT) {
      throw new Error(`Percentual não reconhecido "${text}" (${ctx}).`);
    }
    entries.push({
      year: Number(year),
      bps,
      text,
      legalBasis: preserveOptionalText(row, "C"),
      sourceUpdatedAt: parseExcelDate(rawCell(row, "D")),
      validity: { start: `${year}-01-01`, end: `${year}-12-31` },
    });
  }

  if (entries.length === 0) {
    throw new Error(`Nenhum ano na ${tableName}.`);
  }
  entries.sort((a, b) => a.year - b.year);
  return entries;
}

/** Tabela de alíquotas da CBS (IT 2026.002). */
export function parseCbsRateRows(rows, sourceId) {
  return parseYearlyCbsRows(rows, {
    tableName: "tabela de alíquotas da CBS",
    headers: [
      "Ano",
      "Alíquota a ser informada nos Documentos Fiscais",
      "Base Legal",
      "Data de atualização",
    ],
  }).map(({ year, bps, text, ...rest }) => ({
    year,
    rateBps: bps,
    rateText: text,
    ...rest,
    sourceId,
  }));
}

/**
 * Tabela do redutor de compras governamentais da CBS (IT 2026.005). A planilha só traz o ano de
 * início. A vigência termina no próprio ano porque o redutor é fixado por exercício (LC 214/2025,
 * arts. 370 e 472): sem linha para o ano, não se usa a de outro.
 */
export function parseGovPurchaseReductionRows(rows, sourceId) {
  return parseYearlyCbsRows(rows, {
    tableName: "tabela do redutor de compras governamentais da CBS",
    headers: [
      "Data de início",
      "Redutor para compras governamentais",
      "Base legal",
      "Data de atualização",
    ],
  }).map(({ year, bps, text, ...rest }) => ({
    year,
    reductionBps: bps,
    reductionText: text,
    ...rest,
    sourceId,
  }));
}

export function parseCstRows(rows, sourceId) {
  const entries = [];

  for (const row of rows.slice(1)) {
    const code = rawCell(row, "A").trim();
    if (!/^\d{3}$/.test(code)) {
      continue;
    }
    const ctx = `CST ${code}`;
    entries.push({
      code,
      description: preserveRequiredText(row, "B", ctx),
      flags: {
        requiresTaxation: parseBitFlag(row, "C", ctx),
        monophasic: parseBitFlag(row, "D", ctx),
        rateReduction: parseBitFlag(row, "E", ctx),
        deferral: parseBitFlag(row, "F", ctx),
        creditTransfer: parseBitFlag(row, "G", ctx),
        presumedCreditIbsZfm: parseBitFlag(row, "H", ctx),
        competenceAdjustment: parseBitFlag(row, "I", ctx),
        baseReduction: parseBitFlag(row, "J", ctx),
      },
      validity: {
        start: null,
        end: null,
      },
      sourceId,
    });
  }

  entries.sort((a, b) => a.code.localeCompare(b.code));
  return entries;
}

export function parseClassTribRows(rows, cstByCode, sourceId) {
  const entries = [];

  for (const row of rows.slice(1)) {
    const code = rawCell(row, "C").trim();
    if (code === "") {
      continue;
    }
    if (!/^\d{6}$/.test(code)) {
      throw new Error(`Código cClassTrib inválido na planilha: "${code}"`);
    }

    const cst = rawCell(row, "A").trim();
    const cstEntry = cstByCode.get(cst);
    if (!cstEntry) {
      throw new Error(`cClassTrib ${code} referencia CST inexistente: "${cst}"`);
    }

    const ctx = `cClassTrib ${code}`;
    entries.push({
      code,
      cst,
      name: preserveRequiredText(row, "D", ctx),
      description: preserveRequiredText(row, "E", ctx),
      rateType: preserveRequiredText(row, "J", ctx),
      reductionIbsBps: parsePercentToBps(rawCell(row, "K"), `${ctx} pRedIBS`),
      reductionCbsBps: parsePercentToBps(rawCell(row, "L"), `${ctx} pRedCBS`),
      flags: {
        regularTaxation: parseBitFlag(row, "M", ctx),
        presumedCredit: parseBitFlag(row, "N", ctx),
        baseReduction: cstEntry.flags.baseReduction,
        monophasicStandard: parseBitFlag(row, "O", ctx),
        monophasicRetention: parseBitFlag(row, "P", ctx),
        monophasicRetained: parseBitFlag(row, "Q", ctx),
        biofuelDifference: parseBitFlag(row, "R", ctx),
        creditReversal: parseBitFlag(row, "S", ctx),
      },
      legalBasis: {
        lc214Article: preserveOptionalText(row, "G"),
        lc214Text: preserveOptionalText(row, "F"),
        cbsRegulation: preserveOptionalText(row, "H"),
        ibsRegulation: preserveOptionalText(row, "I"),
        annex: preserveOptionalText(row, "AP"),
        legislationUrl: preserveOptionalText(row, "AQ"),
      },
      documents: {
        nfeAbi: parseBitFlag(row, "Y", ctx),
        nfe: parseBitFlag(row, "Z", ctx),
        nfce: parseBitFlag(row, "AA", ctx),
        cte: parseBitFlag(row, "AB", ctx),
        cteos: parseBitFlag(row, "AC", ctx),
        bpe: parseBitFlag(row, "AD", ctx),
        bpeta: parseBitFlag(row, "AE", ctx),
        bpetm: parseBitFlag(row, "AF", ctx),
        nf3e: parseBitFlag(row, "AG", ctx),
        nfse: parseBitFlag(row, "AH", ctx),
        nfseVia: parseBitFlag(row, "AI", ctx),
        nfcom: parseBitFlag(row, "AJ", ctx),
        nfag: parseBitFlag(row, "AK", ctx),
        nfgas: parseBitFlag(row, "AL", ctx),
        dere: parseBitFlag(row, "AM", ctx),
        dir: parseBitFlag(row, "AN", ctx),
        duimp: parseBitFlag(row, "AO", ctx),
      },
      simplesNacionalGrossRevenueType: parseOptionalInteger(row, "T", ctx),
      donationType: parseOptionalInteger(row, "U", ctx),
      validity: {
        start: parseExcelDate(rawCell(row, "V")),
        end: parseExcelDate(rawCell(row, "W")),
      },
      sourceUpdatedAt: parseExcelDate(rawCell(row, "X")),
      sourceId,
    });
  }

  entries.sort((a, b) => a.code.localeCompare(b.code));
  return entries;
}

export function parseCredPresRows(rows, sourceId) {
  const entries = [];

  for (const row of rows.slice(1)) {
    const code = rawCell(row, "A").trim();
    if (code === "") {
      continue;
    }
    if (!/^\d{2}$/.test(code)) {
      throw new Error(`Código cCredPres inválido na planilha: "${code}"`);
    }

    const ctx = `cCredPres ${code}`;
    entries.push({
      code,
      description: preserveRequiredText(row, "B", ctx),
      lc214Reference: preserveRequiredText(row, "C", ctx),
      appropriatesViaInvoice: parseBitFlag(row, "D", ctx),
      appropriatesViaEvent: parseBitFlag(row, "E", ctx),
      deductsFromTotal: parseOptionalBitFlag(row, "F", ctx),
      appliesToCbs: parseBitFlag(row, "G", ctx),
      appliesToIbs: parseBitFlag(row, "H", ctx),
      requiresPaymentDeclaration: parseBitFlag(row, "S", ctx),
      cbsRateType: preserveOptionalText(row, "I"),
      ibsRateType: preserveOptionalText(row, "J"),
      cbsRateRule: preserveOptionalText(row, "K"),
      ibsRateRule: preserveOptionalText(row, "L"),
      cbsFixedRateBps: parseExcelFractionCellToBps(row.K, `${ctx} pAliqCredPresCBS`),
      ibsFixedRateBps: parseExcelFractionCellToBps(row.L, `${ctx} pAliqCredPresIBS`),
      ibsTransitionReduction: preserveOptionalText(row, "M"),
      referencedClassTrib: preserveOptionalText(row, "N"),
      documents: {
        nfe: parseBitFlag(row, "T", ctx),
        nfce: parseBitFlag(row, "U", ctx),
        cte: parseBitFlag(row, "V", ctx),
        nfse: parseBitFlag(row, "W", ctx),
      },
      validity: {
        cbs: {
          start: parseExcelDate(rawCell(row, "O")),
          end: parseExcelDate(rawCell(row, "P")),
        },
        ibs: {
          start: parseExcelDate(rawCell(row, "Q")),
          end: parseExcelDate(rawCell(row, "R")),
        },
      },
      sourceId,
    });
  }

  entries.sort((a, b) => a.code.localeCompare(b.code));
  return entries;
}
