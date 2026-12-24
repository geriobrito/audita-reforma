/**
 * Pontos em que o código e a fonte não batem, ou a fonte não basta, à espera de decisão do
 * mantenedor. Registrar aqui não muda o relatório.
 */
export interface OpenDecision {
  readonly question: string;
  readonly currentBehavior: string;
  /** O que a decisão libera no teste de cobertura. */
  readonly covers: readonly ("missingAuthority" | "validity" | "conflict")[];
}

export const OPEN_DECISIONS = {
  G1: {
    question:
      "IBSCBS em NF-e de ajuste deve continuar erro? Só a NT 2025.002 (regra UB12-05) o proíbe, a rejeição 1307 não está ativa e a NT se contradiz sobre a produção: o cronograma diz 26/04/2027, e a regra, implementação futura.",
    currentBehavior: "Erro desde 04/12/2026, publicação da regra.",
    covers: ["missingAuthority", "validity", "conflict"],
  },
  G2: {
    question:
      "Total vBCIBSCBS diferente da soma deve continuar erro? A NT 2025.002 v1.60 removeu a regra W35-10 e tornou o campo facultativo. Resta o texto do leiaute.",
    currentBehavior: "Erro quando o campo é informado com valor diferente.",
    covers: ["missingAuthority", "validity"],
  },
  G3: {
    question:
      "Totais vCredPresCondSus do IBS e da CBS devem continuar erro? Não há rejeição, só o texto do leiaute.",
    currentBehavior: "Erro quando o total difere da soma dos itens.",
    covers: ["missingAuthority", "validity"],
  },
  G4: {
    question:
      "Grupos, códigos, cálculo e totais devem gerar erro em nota de 2025, sem data ou anterior à produção da regra?",
    currentBehavior: "Erro em qualquer data, e também sem data quando a regra não depende dela.",
    covers: ["validity"],
  },
  G5: {
    question:
      "A falta do destaque na NFS-e deve continuar erro? O Ato Conjunto nº 4/2026 fecha a obrigação, mas a regra E0855 e os comunicados do CGNFS-e se contradizem sobre a rejeição.",
    currentBehavior: "Erro desde 01/10/2026, com a contradição explicada na mensagem.",
    covers: ["conflict"],
  },
  G6: {
    question:
      "CST ou cClassTrib ausente ou fora de vigência deve continuar erro? A lei e o leiaute exigem o código, e a tabela oficial traz a vigência, mas nenhuma regra de rejeição própria foi identificada. Na NFS-e, o mesmo vale para o CST inexistente.",
    currentBehavior: "Erro.",
    covers: ["missingAuthority", "validity"],
  },
  G7: {
    question:
      "O que muda se o plenário do STF não referendar o acordo das ADIs 8.053 e 8.071, que adia para 01/03/2027 o que começaria em 01/01/2027?",
    currentBehavior: "O adiamento é aplicado: em janeiro e fevereiro de 2027, aviso no lugar de erro.",
    covers: ["validity", "conflict"],
  },
  G8: {
    question:
      "Desde quando vale cada regra do Anexo I da NFS-e? A data de produção de cada uma não foi localizada, e a conferência cobre só 2026, por escolha de escopo.",
    currentBehavior: "As regras valem para toda competência de 2026, nos leiautes 1.01 e 1.02.",
    covers: ["validity"],
  },
} as const satisfies Record<string, OpenDecision>;

export type OpenDecisionId = keyof typeof OPEN_DECISIONS;
