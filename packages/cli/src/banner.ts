import { CORE_VERSION } from "@audita-reforma/core";
import { getManifest } from "@audita-reforma/dados";

export function formatCliBanner(): string {
  const manifest = getManifest();
  const versions = manifest.entries.map((entry) => `${entry.table} ${entry.documentVersion}`).join(" | ");
  return `Audita Reforma CLI v${CORE_VERSION} — conferência local de IBS/CBS em NF-e e NFS-e nacional (${versions})`;
}
