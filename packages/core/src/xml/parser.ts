import { XmlParseError, XmlSecurityError } from "../errors.js";
import { utf8ByteLength } from "../money.js";
import type { ParseOptions } from "../types.js";

export interface XmlElementNode {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: readonly XmlElementNode[];
  readonly text: string;
}

export const DEFAULT_PARSE_LIMITS = {
  maxXmlBytes: 5 * 1024 * 1024, // 5 MiB em UTF-8
  maxDepth: 64,
  maxNodes: 100_000,
  maxAttributesPerElement: 64,
} as const;

function stripNamespacePrefix(qualifiedName: string): string {
  const colonIndex = qualifiedName.indexOf(":");
  return colonIndex === -1 ? qualifiedName : qualifiedName.slice(colonIndex + 1);
}

function isWhitespaceCode(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}

function isNameStartChar(ch: string): boolean {
  return /^[A-Za-z_:\u00C0-\u02FF\u0370-\u1FFF]$/.test(ch);
}

function isNameChar(ch: string): boolean {
  return /^[A-Za-z0-9._:\-\u00B7\u00C0-\u02FF\u0370-\u1FFF]$/.test(ch);
}

function assertValidXmlControlChars(text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (
      code === 0x00 ||
      (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d)
    ) {
      throw new XmlSecurityError(
        "XML_INVALID_CONTROL_CHAR",
        "XML contém caractere de controle proibido ou byte nulo.",
      );
    }
  }
}

function decodeStrictEntities(raw: string): string {
  if (!raw.includes("&")) {
    return raw;
  }

  let out = "";
  let i = 0;

  while (i < raw.length) {
    const amp = raw.indexOf("&", i);
    if (amp === -1) {
      out += raw.slice(i);
      break;
    }

    out += raw.slice(i, amp);
    const semi = raw.indexOf(";", amp + 1);
    if (semi === -1 || semi === amp + 1 || semi - amp > 128) {
      throw new XmlParseError("XML_MALFORMED", "Referência de entidade XML malformada.");
    }

    const entity = raw.slice(amp + 1, semi);
    switch (entity) {
      case "amp":
        out += "&";
        break;
      case "lt":
        out += "<";
        break;
      case "gt":
        out += ">";
        break;
      case "quot":
        out += '"';
        break;
      case "apos":
        out += "'";
        break;
      default: {
        if (entity.startsWith("#x") || entity.startsWith("#X")) {
          const hex = entity.slice(2);
          if (!/^[0-9a-fA-F]{1,6}$/.test(hex)) {
            throw new XmlSecurityError(
              "XML_ENTITY_FORBIDDEN",
              "Referência numérica hexadecimal XML inválida.",
            );
          }
          const cp = Number.parseInt(hex, 16);
          if (
            (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) ||
            cp > 0x10ffff ||
            (cp >= 0xd800 && cp <= 0xdfff) ||
            cp === 0xfffe ||
            cp === 0xffff
          ) {
            throw new XmlSecurityError(
              "XML_ENTITY_FORBIDDEN",
              "Code point proibido em referência numérica XML.",
            );
          }
          out += String.fromCodePoint(cp);
        } else if (entity.startsWith("#")) {
          const dec = entity.slice(1);
          if (!/^\d{1,7}$/.test(dec)) {
            throw new XmlSecurityError(
              "XML_ENTITY_FORBIDDEN",
              "Referência numérica decimal XML inválida.",
            );
          }
          const cp = Number.parseInt(dec, 10);
          if (
            (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) ||
            cp > 0x10ffff ||
            (cp >= 0xd800 && cp <= 0xdfff) ||
            cp === 0xfffe ||
            cp === 0xffff
          ) {
            throw new XmlSecurityError(
              "XML_ENTITY_FORBIDDEN",
              "Code point proibido em referência numérica XML.",
            );
          }
          out += String.fromCodePoint(cp);
        } else if (/^[A-Za-z_][A-Za-z0-9._:-]*$/.test(entity)) {
          throw new XmlSecurityError(
            "XML_ENTITY_FORBIDDEN",
            "Entidade XML externa ou não pré-definida é proibida.",
          );
        } else {
          throw new XmlParseError("XML_MALFORMED", "Referência de entidade XML malformada.");
        }
      }
    }

    i = semi + 1;
  }

  return out;
}

/**
 * Parser XML 1.0 seguro, linear e sem dependências externas.
 * Rejeita DTD/XXE, entidades customizadas, excesso de tamanho (em bytes UTF-8),
 * profundidade e quantidade de nós.
 */
export function parseXmlStrict(xmlInput: string, options: ParseOptions = {}): XmlElementNode {
  if (typeof xmlInput !== "string") {
    throw new XmlParseError("XML_MALFORMED", "Entrada XML deve ser uma string.");
  }

  const maxXmlBytes = options.maxXmlBytes ?? DEFAULT_PARSE_LIMITS.maxXmlBytes;
  const maxDepth = options.maxDepth ?? DEFAULT_PARSE_LIMITS.maxDepth;
  const maxNodes = options.maxNodes ?? DEFAULT_PARSE_LIMITS.maxNodes;
  const maxAttributes =
    options.maxAttributesPerElement ?? DEFAULT_PARSE_LIMITS.maxAttributesPerElement;

  const byteLen = utf8ByteLength(xmlInput);
  if (byteLen === 0) {
    throw new XmlParseError("XML_MALFORMED", "Arquivo XML vazio.");
  }
  if (byteLen > maxXmlBytes) {
    throw new XmlSecurityError(
      "XML_TOO_LARGE",
      `Arquivo XML excede o limite permitido de ${maxXmlBytes} bytes UTF-8.`,
    );
  }

  assertValidXmlControlChars(xmlInput);

  // Remove UTF-8 BOM se presente
  const src = xmlInput.charCodeAt(0) === 0xfeff ? xmlInput.slice(1) : xmlInput;
  const len = src.length;
  let pos = 0;
  let nodeCount = 0;

  function skipWhitespace(): void {
    while (pos < len && isWhitespaceCode(src.charCodeAt(pos))) {
      pos += 1;
    }
  }

  function skipComment(): void {
    const end = src.indexOf("-->", pos + 4);
    if (end === -1) {
      throw new XmlParseError("XML_MALFORMED", "Comentário XML não fechado.");
    }
    const body = src.slice(pos + 4, end);
    if (body.includes("--")) {
      throw new XmlParseError("XML_MALFORMED", "Sequência '--' proibida dentro de comentário XML.");
    }
    pos = end + 3;
  }

  function skipProcessingInstruction(): void {
    const end = src.indexOf("?>", pos + 2);
    if (end === -1) {
      throw new XmlParseError("XML_MALFORMED", "Instrução de processamento XML não fechada.");
    }
    pos = end + 2;
  }

  function readCdata(): string {
    const end = src.indexOf("]]>", pos + 9);
    if (end === -1) {
      throw new XmlParseError("XML_MALFORMED", "Seção CDATA não fechada.");
    }
    const content = src.slice(pos + 9, end);
    pos = end + 3;
    return content;
  }

  function assertNotForbiddenDeclaration(): void {
    const upper = src.slice(pos, pos + 12).toUpperCase();
    if (
      upper.startsWith("<!DOCTYPE") ||
      upper.startsWith("<!ENTITY") ||
      upper.startsWith("<!ELEMENT") ||
      upper.startsWith("<!ATTLIST") ||
      upper.startsWith("<!NOTATION")
    ) {
      throw new XmlSecurityError(
        "XML_DTD_FORBIDDEN",
        "Declaração DTD ou entidade externa (XXE) é proibida neste parser.",
      );
    }
  }

  function readName(): string {
    if (pos >= len || !isNameStartChar(src[pos] ?? "")) {
      throw new XmlParseError("XML_MALFORMED", "Nome de elemento ou atributo XML inválido.");
    }
    const start = pos;
    pos += 1;
    while (pos < len && isNameChar(src[pos] ?? "")) {
      pos += 1;
    }
    return src.slice(start, pos);
  }

  function parseElement(depth: number): XmlElementNode {
    if (depth > maxDepth) {
      throw new XmlSecurityError(
        "XML_MAX_DEPTH",
        `Profundidade de aninhamento XML excede o limite permitido (${maxDepth}).`,
      );
    }

    nodeCount += 1;
    if (nodeCount > maxNodes) {
      throw new XmlSecurityError(
        "XML_MAX_NODES",
        `Quantidade de elementos XML excede o limite permitido (${maxNodes}).`,
      );
    }

    // Consome '<'
    pos += 1;
    const rawTagName = readName();
    const localName = stripNamespacePrefix(rawTagName);
    const attributes = new Map<string, string>();

    while (pos < len) {
      const wsBefore = pos;
      skipWhitespace();

      if (src.startsWith("/>", pos)) {
        pos += 2;
        return {
          name: localName,
          attributes,
          children: [],
          text: "",
        };
      }

      if (src[pos] === ">") {
        pos += 1;
        break;
      }

      if (pos === wsBefore) {
        throw new XmlParseError("XML_MALFORMED", "Separador ausente antes de atributo XML.");
      }

      if (attributes.size >= maxAttributes) {
        throw new XmlSecurityError(
          "XML_MAX_ATTRIBUTES",
          `Número de atributos por elemento excede o limite permitido (${maxAttributes}).`,
        );
      }

      const rawAttrName = readName();
      const attrName = stripNamespacePrefix(rawAttrName);
      skipWhitespace();
      if (src[pos] !== "=") {
        throw new XmlParseError("XML_MALFORMED", "Sinal '=' esperado após nome de atributo XML.");
      }
      pos += 1;
      skipWhitespace();

      const quote = src[pos];
      if (quote !== '"' && quote !== "'") {
        throw new XmlParseError("XML_MALFORMED", "Aspas esperadas no valor de atributo XML.");
      }
      pos += 1;

      const valueStart = pos;
      const valueEnd = src.indexOf(quote, valueStart);
      if (valueEnd === -1) {
        throw new XmlParseError("XML_MALFORMED", "Valor de atributo XML não fechado.");
      }
      const rawAttrValue = src.slice(valueStart, valueEnd);
      if (rawAttrValue.includes("<")) {
        throw new XmlParseError("XML_MALFORMED", "Caractere '<' proibido em valor de atributo XML.");
      }
      pos = valueEnd + 1;

      if (attributes.has(attrName)) {
        throw new XmlParseError("XML_MALFORMED", "Atributo XML duplicado no mesmo elemento.");
      }
      attributes.set(attrName, decodeStrictEntities(rawAttrValue));
    }

    if (pos >= len && src[pos - 1] !== ">") {
      throw new XmlParseError("XML_MALFORMED", "Tag de abertura XML truncada.");
    }

    const children: XmlElementNode[] = [];
    let textBuffer = "";

    while (pos < len) {
      const nextLt = src.indexOf("<", pos);
      if (nextLt === -1) {
        throw new XmlParseError("XML_MALFORMED", "Tag XML não fechada (documento truncado).");
      }

      if (nextLt > pos) {
        const textChunk = src.slice(pos, nextLt);
        if (textChunk.includes("]]>")) {
          throw new XmlParseError("XML_MALFORMED", "Sequência ']]>' inválida fora de CDATA.");
        }
        textBuffer += decodeStrictEntities(textChunk);
        pos = nextLt;
      }

      if (src.startsWith("</", pos)) {
        pos += 2;
        const closingRaw = readName();
        skipWhitespace();
        if (src[pos] !== ">") {
          throw new XmlParseError("XML_MALFORMED", "Tag de fechamento XML malformada.");
        }
        pos += 1;
        if (closingRaw !== rawTagName) {
          throw new XmlParseError("XML_MALFORMED", "Tag de fechamento XML incompatível.");
        }
        return {
          name: localName,
          attributes,
          children,
          text: textBuffer,
        };
      }

      if (src.startsWith("<!--", pos)) {
        skipComment();
        continue;
      }

      if (src.startsWith("<![CDATA[", pos)) {
        textBuffer += readCdata();
        continue;
      }

      if (src.startsWith("<?", pos)) {
        skipProcessingInstruction();
        continue;
      }

      if (src.startsWith("<!", pos)) {
        assertNotForbiddenDeclaration();
        throw new XmlParseError("XML_MALFORMED", "Declaração XML não suportada.");
      }

      children.push(parseElement(depth + 1));
    }

    throw new XmlParseError("XML_MALFORMED", "Tag XML não fechada ao final do documento.");
  }

  // Prólogo: espaços, declaração XML, PIs e comentários
  while (pos < len) {
    skipWhitespace();
    if (pos >= len) {
      throw new XmlParseError("XML_MALFORMED", "Documento XML sem elemento raiz.");
    }
    if (src.startsWith("<?", pos)) {
      skipProcessingInstruction();
      continue;
    }
    if (src.startsWith("<!--", pos)) {
      skipComment();
      continue;
    }
    if (src.startsWith("<!", pos)) {
      assertNotForbiddenDeclaration();
      throw new XmlParseError("XML_MALFORMED", "Declaração XML inválida no prólogo.");
    }
    if (src[pos] === "<") {
      break;
    }
    throw new XmlParseError("XML_MALFORMED", "Conteúdo inesperado antes do elemento raiz XML.");
  }

  const root = parseElement(1);

  // Epílogo: apenas espaços, comentários ou PIs
  while (pos < len) {
    skipWhitespace();
    if (pos >= len) {
      break;
    }
    if (src.startsWith("<!--", pos)) {
      skipComment();
      continue;
    }
    if (src.startsWith("<?", pos)) {
      skipProcessingInstruction();
      continue;
    }
    throw new XmlParseError("XML_MALFORMED", "Conteúdo inesperado após o elemento raiz XML.");
  }

  return root;
}
