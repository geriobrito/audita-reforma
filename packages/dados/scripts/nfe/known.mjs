import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { LIST_PAGES } from "./sources.mjs";

export const KNOWN_PATH = fileURLToPath(new URL("./known.json", import.meta.url));

const isText = (value) => typeof value === "string" && value !== "";
const isHash = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

/** Lista do que o mantenedor já revisou. Fora do formato, a conferência não começa. */
export function parseKnown(json) {
  const known = JSON.parse(json);
  const files = LIST_PAGES.flatMap(({ id }) => known.pages?.[id] ?? [null]);
  const isValid =
    files.every(
      (file) =>
        isText(file?.id) &&
        isText(file.title) &&
        (file.sha256 === undefined || (isHash(file.sha256) && Number.isInteger(file.size))),
    ) &&
    Array.isArray(known.externalLinks) &&
    known.externalLinks.every(isText) &&
    Array.isArray(known.notices) &&
    known.notices.length > 0 &&
    known.notices.every(({ id, title, sha256 }) => Number.isInteger(id) && isText(title) && isHash(sha256)) &&
    Array.isArray(known.schedule) &&
    known.schedule.length > 0 &&
    known.schedule.every(isText);
  if (!isValid) {
    throw new Error("known.json fora do formato.");
  }
  return known;
}

export function readKnown() {
  return parseKnown(fs.readFileSync(KNOWN_PATH, "utf8"));
}

/** Um registro por linha: o diff mostra exatamente o que o mantenedor está aceitando. */
export function formatKnown({ checkedAt, pages, externalLinks, notices, schedule }) {
  const formatList = (items, indent) =>
    items.length === 0
      ? "[]"
      : `[\n${items.map((item) => `${indent}  ${JSON.stringify(item)}`).join(",\n")}\n${indent}]`;
  const lists = LIST_PAGES.map(({ id }) => `    ${JSON.stringify(id)}: ${formatList(pages[id], "    ")}`);
  return [
    "{",
    `  "checkedAt": ${JSON.stringify(checkedAt)},`,
    `  "pages": {\n${lists.join(",\n")}\n  },`,
    `  "externalLinks": ${formatList(externalLinks, "  ")},`,
    `  "notices": ${formatList(notices, "  ")},`,
    `  "schedule": ${formatList(schedule, "  ")}`,
    "}",
    "",
  ].join("\n");
}
