import { CORE_VERSION } from "@audita-reforma/core";
import { getManifest } from "@audita-reforma/dados";

export function formatCliBanner(): string {
  const manifest = getManifest();
  const versions = manifest.entries.map((entry) => `${entry.table} ${entry.documentVersion}`).join(" | ");
  return `Audita Reforma CLI v${CORE_VERSION} — conferência local de NF-e IBS/CBS (${versions})`;
}
