import { CORE_VERSION } from "@audita-reforma/core";

export function getAppSummary(): string {
  return `Audita Reforma — versão ${CORE_VERSION}. Processamento local no navegador.`;
}
