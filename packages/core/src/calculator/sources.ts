import { getManifest } from "@audita-reforma/dados";
import type { OfficialTableName } from "@audita-reforma/dados";
import { SOURCES } from "../rules/registry/sources.js";

const NT = `NT 2025.002 v${SOURCES.nt2025002.version}`;

/** Fontes da conta, comuns a todo resultado calculado. */
export const BASE_SOURCE =
  "LC 214/2025, art. 12, caput e § 2º (base de cálculo: valor da operação, sem os valores que a lei exclui)";
export const FORMULA_SOURCE = `${NT}, regras UB28-10, UB47-10 e UB66-10 (alíquota efetiva), UB35-10, UB54-10 e UB67-10 (valor de cada tributo) e UB54a-10 (IBS total)`;

/** Versão da tabela oficial, como está no manifesto de packages/dados. */
export function describeTable(table: OfficialTableName, title: string): string {
  const entry = getManifest().entries.find((item) => item.table === table);
  if (!entry) {
    throw new Error(`Tabela não encontrada no manifesto: ${table}`);
  }
  return `${entry.documentVersion} (${title})`;
}
