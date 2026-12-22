import fs from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { parseReleaseNotes } from "./src/release-notes/parse-changelog";

const MODULE_ID = "virtual:release-notes";
const RESOLVED_ID = `\0${MODULE_ID}`;
const CHANGELOG_PATH = fileURLToPath(new URL("../../CHANGELOG.md", import.meta.url));

/**
 * Entrega ao site os resumos do CHANGELOG como dados prontos. A leitura acontece no build: um
 * CHANGELOG fora do formato interrompe a geração do site, e o arquivo inteiro não vai no pacote.
 */
export function releaseNotesPlugin(): Plugin {
  return {
    name: "audita-reforma-release-notes",
    resolveId: (id) => (id === MODULE_ID ? RESOLVED_ID : undefined),
    load(id) {
      if (id !== RESOLVED_ID) {
        return undefined;
      }
      this.addWatchFile(CHANGELOG_PATH);
      const notes = parseReleaseNotes(fs.readFileSync(CHANGELOG_PATH, "utf8"));
      return `export const releaseNotes = ${JSON.stringify(notes)};`;
    },
  };
}
