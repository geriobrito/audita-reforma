import type { ValidityPeriod } from "@audita-reforma/dados";
import type { FINDING_ACTIONS, NOTICE_ACTIONS } from "../actions.js";
import type { NFSE_FINDING_ACTIONS, NFSE_NOTICE_ACTIONS } from "../nfse/actions.js";
import type { DecisionId } from "./decisions.js";
import type { SourceId } from "./sources.js";

/**
 * Formato do registro de regras: uma entrada por condição que gera um achado ou um aviso. O registro
 * é interno: não sai no relatório nem na API pública do pacote.
 */

export type SourceKind =
  | "law"
  | "decree"
  | "resolution"
  | "jointAct"
  | "courtDecision"
  | "technicalNote"
  | "officialTable"
  | "layout"
  | "officialNotice";

interface SourceBase {
  readonly title: string;
  readonly kind: SourceKind;
  /** Versão ou redação consultada; null quando o documento não tem versão. */
  readonly version: string | null;
  /** Dia em que o endereço foi aberto e o conteúdo, conferido. */
  readonly consultedAt: string;
}

/** Fonte com endereço oficial aberto e conferido. */
export interface LinkedSource extends SourceBase {
  readonly url: string;
  /** SHA-256 do arquivo; null em página, que muda a cada acesso. */
  readonly sha256: string | null;
}

/** Tabela transcrita em packages/dados: endereço e hash ficam no manifesto do pacote. */
export interface ManifestSource extends SourceBase {
  readonly manifestId: string;
}

/** Fonte citada sem endereço oficial estável, com o motivo. */
export interface UnlinkedSource extends SourceBase {
  readonly urlGap: string;
}

export type OfficialSource = LinkedSource | ManifestSource | UnlinkedSource;

/** Trecho de uma fonte que sustenta a entrada. */
export interface SourceRef {
  readonly source: SourceId;
  /** Artigo, regra, item ou coluna. */
  readonly item: string;
  /** Rejeição do autorizador, quando a fonte a prevê. */
  readonly rejection?: string;
  /**
   * O trecho cria o dever geral (documento idôneo, por exemplo), mas não trata deste campo. Sozinho
   * não basta para um erro.
   */
  readonly isGeneral?: true;
}

/** O que falta na fundamentação, com o motivo. */
export interface SourceGap {
  readonly gap: string;
}

/** Período com a fonte que o fixa. */
export interface RegisteredPeriod extends ValidityPeriod {
  readonly basis: readonly SourceRef[];
}

export type RuleRegime = "regular" | "simples" | "mei";

/** Data da nota que decide se a regra vale. */
export type DecidingDate =
  | "dhEmi"
  | "dCompet"
  /** dhEmi, com dhSaiEnt e dPrevEntrega: se ficam em lados diferentes, a nota não prova a data. */
  | "simplesDates";

export interface Calculation {
  readonly formula: string;
  /** Diferença aceita: valor em reais ou "exato". */
  readonly tolerance: string;
}

/**
 * Datas da nota em que a condição vale: um ou mais períodos, com ou sem a nota sem data válida, ou
 * qualquer data. "always" inclui a nota sem data, salvo se a data estiver no contexto exigido.
 */
export type Span<PeriodName extends string> =
  readonly [PeriodName | "withoutDate", ...(PeriodName | "withoutDate")[]] | "always";

interface EntryBase<PeriodName extends string> {
  /** O que a condição confere, em uma linha. Uso interno. */
  readonly title: string;
  readonly document: "NF-e" | "NFS-e";
  readonly regimes: readonly RuleRegime[];
  /** Tags sem as quais a condição não pode ser afirmada. */
  readonly requiredContext: readonly string[];
  /** Pelo menos uma fonte ou uma lacuna com motivo. */
  readonly sources: readonly [SourceRef | SourceGap, ...(SourceRef | SourceGap)[]];
  readonly validity: {
    readonly decidedBy: DecidingDate;
    /** Desde quando a fonte sustenta a condição, ou por que não se sabe. */
    readonly official: Span<PeriodName> | { readonly unknown: string };
    /** Quando o código aponta a condição hoje. */
    readonly applied: Span<PeriodName>;
  };
  /** Campos ou grupos em que a ocorrência aparece no relatório. */
  readonly fields: readonly [string, ...string[]];
  /** null quando a condição é de presença ou de consulta a tabela. */
  readonly calculation: Calculation | null;
  /** Entradas que a mesma causa pode disparar junto. */
  readonly relatedTo?: readonly string[];
  readonly decisions?: readonly DecisionId[];
}

/** O código da regra é o prefixo do id da entrada (por exemplo, "CR001.missingIbsCbs"). */
export interface FindingEntry<PeriodName extends string> extends EntryBase<PeriodName> {
  /**
   * warning: a nota contraria uma fonte que não basta para erro, ou os dados dela não combinam e ela
   * não mostra qual está errado.
   */
  readonly outcome: "error" | "warning";
  /**
   * Período em que a condição é erro. Fora dele, ou em nota sem data, sai como aviso, que não soma no
   * impacto (decisão G4). Ausente: a gravidade não depende da data.
   */
  readonly errorSince?: PeriodName;
  /** summed: a diferença entra no impacto em reais do lote, quando a condição é erro. */
  readonly impact: "summed" | "notSummed";
  readonly action: keyof typeof FINDING_ACTIONS | keyof typeof NFSE_FINDING_ACTIONS;
}

export interface NoticeEntry<PeriodName extends string> extends EntryBase<PeriodName> {
  /**
   * warning: algo na nota contraria uma orientação oficial, sem base para erro. unchecked: faltou
   * dado ou fonte para concluir. No relatório, os dois saem como NOT_CHECKED, com a natureza em `kind`.
   */
  readonly outcome: "warning" | "unchecked";
  readonly impact: "notSummed";
  readonly action: keyof typeof NOTICE_ACTIONS | keyof typeof NFSE_NOTICE_ACTIONS;
}
