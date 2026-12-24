import fs from "node:fs";
import { fileURLToPath } from "node:url";

export const REGISTRY_PATH = fileURLToPath(new URL("../../../../docs/fontes-nfse.md", import.meta.url));
export const KNOWN_FILES_PATH = fileURLToPath(new URL("./known-files.json", import.meta.url));

/** Lista do que já foi visto no portal. Comunicado registrado sem hash interrompe a conferência. */
export function parseKnown(json, registry) {
  const known = JSON.parse(json);
  if (!Array.isArray(known.files) || !Array.isArray(known.notices)) {
    throw new Error("known-files.json fora do formato.");
  }
  const missing = registry.notices.find((url) => !/^[0-9a-f]{64}$/.test(known.noticeTexts?.[url] ?? ""));
  if (missing !== undefined) {
    throw new Error(`known-files.json sem o hash do comunicado registrado: ${missing}`);
  }
  return known;
}

export function readKnown(registry) {
  return parseKnown(fs.readFileSync(KNOWN_FILES_PATH, "utf8"), registry);
}
