import fs from "node:fs";
import { fileURLToPath } from "node:url";

export const REGISTRY_PATH = fileURLToPath(new URL("../../../../docs/fontes-nfse.md", import.meta.url));
export const KNOWN_FILES_PATH = fileURLToPath(new URL("./known-files.json", import.meta.url));
export const KNOWN_LAW_PATH = fileURLToPath(new URL("./known-law.json", import.meta.url));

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
  if (typeof known.annexNotice !== "string") {
    throw new Error("known-files.json sem o aviso sobre o Anexo VIII.");
  }
  return known;
}

/** Normas já revisadas e linhas de cada trecho da LC 214, para mostrar no aviso o que mudou. */
export function parseKnownLaw(json, excerpts) {
  const law = JSON.parse(json);
  const isValidNorm = ({ code, name, related }) =>
    typeof code === "string" && typeof name === "string" && Array.isArray(related);
  if (!Array.isArray(law.norms) || law.norms.length === 0 || !law.norms.every(isValidNorm)) {
    throw new Error("known-law.json sem a lista de normas no formato esperado.");
  }
  const missing = excerpts.find(({ id }) => !Array.isArray(law.excerpts?.[id]));
  if (missing !== undefined) {
    throw new Error(`known-law.json sem as linhas do trecho registrado: ${missing.id}`);
  }
  return law;
}

export function readKnownLaw(excerpts) {
  return parseKnownLaw(fs.readFileSync(KNOWN_LAW_PATH, "utf8"), excerpts);
}

export function readKnown(registry) {
  return parseKnown(fs.readFileSync(KNOWN_FILES_PATH, "utf8"), registry);
}
