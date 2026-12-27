import type { IsoDate } from "@audita-reforma/dados";

/**
 * Pontos em que o código e a fonte não batem, ou a fonte não basta. A pergunta fica registrada também
 * depois da resposta do mantenedor, para que o motivo não se perca. Registrar aqui não muda o relatório.
 */
export interface RuleDecision {
  readonly question: string;
  readonly currentBehavior: string;
  /** Resposta do mantenedor; null enquanto a pergunta está aberta. */
  readonly decision: { readonly date: IsoDate; readonly result: string } | null;
  /** O que a entrada pode ter sem reprovar no teste, por causa desta pergunta. */
  readonly covers: readonly ("missingAuthority" | "validity" | "conflict")[];
}

export const DECISIONS = {
  G1: {
    question:
      "IBSCBS em NF-e de ajuste é erro? Só a NT 2025.002 (regra UB12-05) o proíbe, a rejeição 1307 não está ativa e a NT se contradiz sobre a produção: o cronograma diz 26/04/2027, e a regra, implementação futura.",
    currentBehavior: "Aviso desde 04/12/2026, publicação da regra.",
    decision: {
      date: "2026-12-25",
      result:
        "Aviso, porque não foi localizada lei que proíba o grupo. Volta à pauta quando a produção da regra for confirmada.",
    },
    covers: ["validity", "conflict"],
  },
  G2: {
    question:
      "Total vBCIBSCBS diferente da soma é erro? A NT 2025.002 v1.60 removeu a regra W35-10 e tornou o campo facultativo. Resta o texto do leiaute.",
    currentBehavior: "Aviso quando o campo é informado com valor diferente.",
    decision: {
      date: "2026-12-25",
      result:
        "Aviso, com esperado, encontrado e diferença. Os números não combinam, mas nada obriga o campo.",
    },
    covers: ["validity"],
  },
  G3: {
    question:
      "Totais vCredPresCondSus do IBS e da CBS diferentes da soma são erro? Não há rejeição, só o texto do leiaute.",
    currentBehavior: "Aviso quando o total difere da soma dos itens.",
    decision: { date: "2026-12-25", result: "Aviso, pelo mesmo motivo da G2." },
    covers: ["validity"],
  },
  G4: {
    question:
      "Grupos, códigos, cálculo e totais devem gerar erro em nota de 2025, sem data ou anterior à produção da regra?",
    currentBehavior:
      "Erro desde 01/01/2026 ou, em oito condições, desde 02/02/2026. Antes disso ou sem data, aviso com o motivo.",
    decision: {
      date: "2026-12-25",
      result:
        "Erro só desde 01/01/2026, quando os documentos passam a ter valor jurídico para os novos tributos, ou desde a produção da regra, se for posterior. Antes disso ou sem data, aviso, que não soma no impacto em reais. Em 26/12/2026, a regra passou a valer também para a falta do CST ou do cClassTrib.",
    },
    covers: ["validity"],
  },
  G5: {
    question:
      "A falta do destaque na NFS-e é erro? O Ato Conjunto nº 4/2026 fecha a obrigação, mas a regra E0855 do Anexo I e os comunicados do CGNFS-e se contradizem sobre a rejeição.",
    currentBehavior: "Erro desde 01/10/2026, com a contradição explicada na mensagem.",
    decision: {
      date: "2026-12-25",
      result:
        "Continua erro: a obrigação está no Ato Conjunto nº 4/2026 e no art. 60 da LC 214/2025. A contradição é só sobre a rejeição, que o relatório mostra como fontes que divergem.",
    },
    covers: ["conflict"],
  },
  G6: {
    question:
      "CST ou cClassTrib ausente ou fora de vigência é erro? A lei e o leiaute exigem o código, e a tabela oficial traz a vigência, mas nenhuma regra de rejeição própria foi identificada. Na NFS-e, o mesmo vale para o CST inexistente.",
    currentBehavior:
      "Erro no código ausente ou inexistente, na NF-e só desde 01/01/2026 (G4). Aviso no código fora de vigência.",
    decision: {
      date: "2026-12-25",
      result:
        "Ausente ou inexistente continua erro: o esquema oficial obriga os dois campos, e a tabela oficial lista os códigos aceitos. Fora de vigência é aviso: a fonte traz as datas, mas não explica o que acontece com a nota emitida fora delas. Em 26/12/2026, o mantenedor decidiu que a falta do código na NF-e segue as datas da G4, como já acontecia com o código inexistente.",
    },
    covers: ["missingAuthority", "validity"],
  },
  G7: {
    question:
      "O que muda se o plenário do STF não referendar o acordo das ADIs 8.053 e 8.071, que adia para 01/03/2027 o que começaria em 01/01/2027? A homologação, de 21/12/2026, tem eficácia imediata. O referendo começou no mesmo dia, teve pedido de destaque e foi para o plenário presencial, sem data marcada, segundo notícias jurídicas; falta confirmar no portal do STF.",
    currentBehavior:
      "O adiamento é aplicado: em janeiro e fevereiro de 2027, aviso no lugar de erro.",
    decision: null,
    covers: ["validity", "conflict"],
  },
  G8: {
    question:
      "Desde quando vale cada regra do Anexo I da NFS-e? A data de produção de cada uma não foi localizada, e a conferência cobre só 2026, por escolha de escopo.",
    currentBehavior:
      "As regras valem para toda competência de 2026, nos leiautes 1.01 e 1.02. O total da nota (vTotNF) é aviso.",
    decision: {
      date: "2026-12-25",
      result:
        "Continua erro o que a lei ou a tabela oficial sustenta sem o Anexo I. Só o vTotNF, que não tem outra base, vira aviso.",
    },
    covers: ["validity"],
  },
  E3: {
    question:
      "A falta do IBSCBS em NF-e de emitente com CPF, até 31/12/2026, é erro? O Ato Conjunto nº 4/2026 inicia a obrigação em 03/08/2026 e não separa a pessoa física, mas os regulamentos da CBS e do IBS só a obrigam desde 01/01/2027.",
    currentBehavior: "Não conferido, com o motivo da data. Até a versão 0.6.0, era erro.",
    decision: {
      date: "2026-12-27",
      result: "Não conferido: a obrigação da pessoa física ainda não tinha começado.",
    },
    covers: ["conflict"],
  },
  E4: {
    question:
      "E desde 01/01/2027? A pessoa física contribuinte passa a ser obrigada, mas o nanoempreendedor sem regime regular está dispensado, e o XML não mostra se o emitente é um.",
    currentBehavior: "Não conferido, pela dispensa do nanoempreendedor.",
    decision: {
      date: "2026-12-27",
      result: "Não conferido, até existir a pergunta que confirme se o emitente é nanoempreendedor.",
    },
    covers: ["conflict"],
  },
  E5: {
    question:
      "A falta do IBSCBS em 2026 continua erro quando o emitente tem CNPJ? Os regulamentos preveem inscrição da pessoa física no CNPJ, e o XML não mostra que ela é pessoa física.",
    currentBehavior: "Erro, com a ressalva de que a pessoa física com CNPJ ainda não estava obrigada.",
    decision: {
      date: "2026-12-27",
      result: "Continua erro, com a ressalva na mensagem e a fonte na base legal.",
    },
    covers: ["conflict"],
  },
} as const satisfies Record<string, RuleDecision>;

export type DecisionId = keyof typeof DECISIONS;
