/** Gerado no build por release-notes-plugin.ts, a partir do CHANGELOG.md da raiz. */
declare module "virtual:release-notes" {
  import type { ReleaseNote } from "./parse-changelog";

  export const releaseNotes: readonly ReleaseNote[];
}
