import { toCalendarDate } from "../calendar-date.js";
import { XmlParseError } from "../errors.js";
import type { XmlElementNode } from "./parser.js";

export function findAllChildren(parent: XmlElementNode, name: string): readonly XmlElementNode[] {
  return parent.children.filter((child) => child.name === name);
}

/**
 * Retorna o único filho com o nome informado ou null se ausente.
 * Rejeita duplicatas com XmlParseError("XML_DUPLICATE_TAG").
 */
export function findUniqueChild(
  parent: XmlElementNode,
  name: string,
  context: string,
): XmlElementNode | null {
  const matches = findAllChildren(parent, name);
  if (matches.length > 1) {
    throw new XmlParseError(
      "XML_DUPLICATE_TAG",
      `Tag <${name}> duplicada em ${context}.`,
    );
  }
  return matches[0] ?? null;
}

export function requireUniqueChild(
  parent: XmlElementNode,
  name: string,
  context: string,
): XmlElementNode {
  const child = findUniqueChild(parent, name, context);
  if (!child) {
    throw new XmlParseError(
      "XML_MISSING_REQUIRED_TAG",
      `Tag obrigatória <${name}> ausente em ${context}.`,
    );
  }
  return child;
}

export function getOptionalText(parent: XmlElementNode, name: string, context: string): string | null {
  const child = findUniqueChild(parent, name, context);
  if (!child) {
    return null;
  }
  const trimmed = child.text.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function requireText(parent: XmlElementNode, name: string, context: string): string {
  const value = getOptionalText(parent, name, context);
  if (value === null) {
    throw new XmlParseError(
      "XML_MISSING_REQUIRED_TAG",
      `Valor obrigatório da tag <${name}> ausente em ${context}.`,
    );
  }
  return value;
}

export function extractIssuedDate(dhEmiRaw: string | null): string | null {
  if (!dhEmiRaw) {
    return null;
  }
  const match = /^(\d{4}-\d{2}-\d{2})(?:T|$)/.exec(dhEmiRaw);
  return toCalendarDate(match?.[1] ?? null);
}
