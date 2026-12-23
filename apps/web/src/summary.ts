import { CORE_VERSION } from "@audita-reforma/core";
import { getManifest } from "@audita-reforma/dados";

export function getAppSummary(): string {
  const manifest = getManifest();
  const cstVersion =
    manifest.entries.find((entry) => entry.table === "cst")?.documentVersion ?? "oficial";
  return `Audita Reforma v${CORE_VERSION} — conferência local de IBS/CBS em NF-e e NFS-e nacional com tabelas ${cstVersion}.`;
}
