import { getManifest } from "@audita-reforma/dados";
import type { DataManifest, DataManifestEntry } from "@audita-reforma/dados";

export const CORE_VERSION = "0.1.0";

export function getLoadedManifest(): DataManifest {
  return getManifest();
}

export type { DataManifest, DataManifestEntry };
