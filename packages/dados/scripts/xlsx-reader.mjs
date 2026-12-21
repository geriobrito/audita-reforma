import { inflateRawSync } from "node:zlib";

export const DEFAULT_XLSX_LIMITS = {
  maxArchiveBytes: 10 * 1024 * 1024, // 10 MB
  maxEntryBytes: 10 * 1024 * 1024, // 10 MB
  maxTotalUncompressedBytes: 25 * 1024 * 1024, // 25 MB
  maxEntries: 200,
  maxCompressionRatio: 100,
};

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;

function assertSafeEntryPath(entryName) {
  if (
    entryName.length === 0 ||
    entryName.includes("\0") ||
    entryName.startsWith("/") ||
    entryName.startsWith("\\") ||
    /^[a-zA-Z]:/.test(entryName)
  ) {
    throw new Error(`Caminho inválido ou inseguro no ZIP: ${entryName}`);
  }

  const normalized = entryName.replace(/\\/g, "/");
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === "..")) {
    throw new Error(`Tentativa de zip slip detectada no ZIP: ${entryName}`);
  }

  return normalized;
}

function findEndOfCentralDirectory(buffer) {
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) {
      return offset;
    }
  }
  throw new Error("Arquivo ZIP inválido: assinatura EOCD não encontrada.");
}

/**
 * Extrai entradas de um arquivo ZIP em memória aplicando limites rígidos contra
 * zip bomb e zip slip (conforme AGENTS.md).
 */
export function readZipEntries(buffer, limits = DEFAULT_XLSX_LIMITS) {
  if (!Buffer.isBuffer(buffer)) {
    throw new TypeError("Esperado Buffer para leitura do arquivo ZIP.");
  }
  if (buffer.length > limits.maxArchiveBytes) {
    throw new Error(
      `Arquivo ZIP excede o limite de ${limits.maxArchiveBytes} bytes (recebido ${buffer.length}).`,
    );
  }

  const eocdOffset = findEndOfCentralDirectory(buffer);
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries > limits.maxEntries) {
    throw new Error(`Arquivo ZIP excede o limite de ${limits.maxEntries} entradas.`);
  }
  if (centralDirOffset + centralDirSize > buffer.length) {
    throw new Error("Diretório central do ZIP fora dos limites do arquivo.");
  }

  const entries = new Map();
  let cursor = centralDirOffset;
  let totalUncompressed = 0;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== CENTRAL_DIR_SIGNATURE) {
      throw new Error("Entrada inválida no diretório central do ZIP.");
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const declaredUncompressedSize = buffer.readUInt32LE(cursor + 24);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const rawName = buffer.toString("utf8", cursor + 46, cursor + 46 + fileNameLength);
    const safeName = assertSafeEntryPath(rawName);
    cursor += 46 + fileNameLength + extraLength + commentLength;

    if (safeName.endsWith("/")) {
      continue;
    }

    if (declaredUncompressedSize > limits.maxEntryBytes) {
      throw new Error(`Entrada ${safeName} excede o limite de tamanho descomprimido.`);
    }
    if (
      compressedSize > 0 &&
      declaredUncompressedSize / compressedSize > limits.maxCompressionRatio
    ) {
      throw new Error(
        `Razão de compressão suspeita (possível zip bomb) na entrada ${safeName}.`,
      );
    }

    if (
      localHeaderOffset + 30 > buffer.length ||
      buffer.readUInt32LE(localHeaderOffset) !== LOCAL_FILE_SIGNATURE
    ) {
      throw new Error(`Cabeçalho local inválido para a entrada ${safeName}.`);
    }

    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) {
      throw new Error(`Dados truncados na entrada ${safeName}.`);
    }

    const compressedSlice = buffer.subarray(dataStart, dataEnd);
    let content;
    if (compressionMethod === 0) {
      content = Buffer.from(compressedSlice);
    } else if (compressionMethod === 8) {
      content = inflateRawSync(compressedSlice, { maxOutputLength: limits.maxEntryBytes });
    } else {
      throw new Error(`Método de compressão ZIP não suportado (${compressionMethod}) em ${safeName}.`);
    }

    if (content.length > limits.maxEntryBytes) {
      throw new Error(`Entrada ${safeName} excedeu o limite real após descompactação.`);
    }
    if (compressedSize > 0 && content.length / compressedSize > limits.maxCompressionRatio) {
      throw new Error(
        `Razão real de compressão suspeita (possível zip bomb) na entrada ${safeName}.`,
      );
    }

    totalUncompressed += content.length;
    if (totalUncompressed > limits.maxTotalUncompressedBytes) {
      throw new Error("Volume total descomprimido do ZIP excede o limite permitido.");
    }

    entries.set(safeName, content);
  }

  return entries;
}

export function assertSafeXml(xmlText, label = "XML") {
  if (/<!\s*DOCTYPE\b/i.test(xmlText) || /<!\s*ENTITY\b/i.test(xmlText)) {
    throw new Error(`DTD ou entidade externa proibida (proteção XXE) detectada em ${label}.`);
  }
}

export function decodeXmlEntities(text) {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (full, entity) => {
    switch (entity) {
      case "amp":
        return "&";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "quot":
        return '"';
      case "apos":
        return "'";
      default: {
        const codePoint = entity.startsWith("#x")
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
        return Number.isNaN(codePoint) ? full : String.fromCodePoint(codePoint);
      }
    }
  });
}

function parseAttributes(tagHeader) {
  const attrs = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*"([^"]*)"/g;
  let match = attrRegex.exec(tagHeader);
  while (match !== null) {
    attrs[match[1]] = decodeXmlEntities(match[2]);
    match = attrRegex.exec(tagHeader);
  }
  return attrs;
}

function extractTextNodes(fragment) {
  const parts = [];
  const textRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let match = textRegex.exec(fragment);
  while (match !== null) {
    parts.push(decodeXmlEntities(match[1]));
    match = textRegex.exec(fragment);
  }
  return parts.join("");
}

function parseSharedStrings(xmlText) {
  assertSafeXml(xmlText, "xl/sharedStrings.xml");
  const strings = [];
  const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
  let match = siRegex.exec(xmlText);
  while (match !== null) {
    strings.push(extractTextNodes(match[1]));
    match = siRegex.exec(xmlText);
  }
  return strings;
}

function parseWorkbookSheets(workbookXml, relsXml) {
  assertSafeXml(workbookXml, "xl/workbook.xml");
  assertSafeXml(relsXml, "xl/_rels/workbook.xml.rels");

  const relTargets = new Map();
  const relRegex = /<Relationship\s+([^>]+?)\/>/g;
  let relMatch = relRegex.exec(relsXml);
  while (relMatch !== null) {
    const attrs = parseAttributes(relMatch[1]);
    if (attrs.Id && attrs.Target) {
      const normalizedTarget = attrs.Target.replace(/^\/+/, "");
      const fullTarget = normalizedTarget.startsWith("xl/")
        ? normalizedTarget
        : `xl/${normalizedTarget}`;
      relTargets.set(attrs.Id, fullTarget);
    }
    relMatch = relRegex.exec(relsXml);
  }

  const sheets = new Map();
  const sheetRegex = /<sheet\s+([^>]+?)\/>/g;
  let sheetMatch = sheetRegex.exec(workbookXml);
  while (sheetMatch !== null) {
    const attrs = parseAttributes(sheetMatch[1]);
    const relId = attrs["r:id"];
    if (attrs.name && relId && relTargets.has(relId)) {
      sheets.set(attrs.name, relTargets.get(relId));
    }
    sheetMatch = sheetRegex.exec(workbookXml);
  }

  return sheets;
}

function parseWorksheetRows(sheetXml, sharedStrings, sheetName) {
  assertSafeXml(sheetXml, sheetName);
  const rows = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch = rowRegex.exec(sheetXml);

  while (rowMatch !== null) {
    const cells = {};
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch = cellRegex.exec(rowMatch[1]);

    while (cellMatch !== null) {
      const attrs = parseAttributes(cellMatch[1]);
      const body = cellMatch[2] ?? "";
      const ref = attrs.r ?? "";
      const col = ref.replace(/\d+$/, "");
      const type = attrs.t ?? "";

      let value = "";
      if (type === "s") {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(body);
        if (vMatch) {
          const idx = Number.parseInt(vMatch[1].trim(), 10);
          value = sharedStrings[idx] ?? "";
        }
      } else if (type === "inlineStr") {
        value = extractTextNodes(body);
      } else {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(body);
        if (vMatch) {
          value = decodeXmlEntities(vMatch[1]);
        }
      }

      if (col) {
        cells[col] = { type, value };
      }
      cellMatch = cellRegex.exec(rowMatch[1]);
    }

    if (Object.values(cells).some((cell) => cell.value.trim().length > 0)) {
      rows.push(cells);
    }

    rowMatch = rowRegex.exec(sheetXml);
  }

  return rows;
}

/**
 * Lê abas de um arquivo .xlsx (OOXML) em memória sem dependências externas.
 */
export function readXlsxWorkbook(buffer, limits = DEFAULT_XLSX_LIMITS) {
  const entries = readZipEntries(buffer, limits);
  const workbookBuf = entries.get("xl/workbook.xml");
  const relsBuf = entries.get("xl/_rels/workbook.xml.rels");

  if (!workbookBuf || !relsBuf) {
    throw new Error("Arquivo .xlsx inválido: xl/workbook.xml ou relacionamentos ausentes.");
  }

  const sharedStringsBuf = entries.get("xl/sharedStrings.xml");
  const sharedStrings = sharedStringsBuf
    ? parseSharedStrings(sharedStringsBuf.toString("utf8"))
    : [];
  const sheetMap = parseWorkbookSheets(workbookBuf.toString("utf8"), relsBuf.toString("utf8"));

  return {
    sheetNames: [...sheetMap.keys()],
    getSheetRows(sheetName) {
      const target = sheetMap.get(sheetName);
      if (!target) {
        throw new Error(
          `Aba "${sheetName}" não encontrada. Abas disponíveis: ${[...sheetMap.keys()].join(", ")}`,
        );
      }
      const sheetBuf = entries.get(target);
      if (!sheetBuf) {
        throw new Error(`Arquivo interno da aba "${sheetName}" ausente: ${target}`);
      }
      return parseWorksheetRows(sheetBuf.toString("utf8"), sharedStrings, sheetName);
    },
  };
}
