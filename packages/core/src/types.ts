import type { IsoDate } from "@audita-reforma/dados";

export interface ParseOptions {
  /** Limite máximo de tamanho do XML em bytes UTF-8 (padrão: 5 MiB). */
  readonly maxXmlBytes?: number;
  /** Profundidade máxima de aninhamento de tags (padrão: 64). */
  readonly maxDepth?: number;
  /** Número máximo de elementos XML processados (padrão: 100.000). */
  readonly maxNodes?: number;
  /** Número máximo de atributos por elemento (padrão: 64). */
  readonly maxAttributesPerElement?: number;
}

export interface ParsedReduction {
  /** Percentual de redução na escala inteira 10^-4 (100% = 1_000_000, 1 bps = 100). */
  readonly reductionRateScale4: number;
  /** Alíquota efetiva informada no XML na escala inteira 10^-4. */
  readonly effectiveRateScale4: number;
}

export interface ParsedDeferral {
  /** Percentual de diferimento na escala inteira 10^-4 (0 a 1_000_000). */
  readonly deferralRateScale4: number;
  /** Valor diferido em centavos inteiros. */
  readonly deferralCents: number;
}

export interface ParsedTaxRefund {
  /** Percentual opcional de devolução de tributo na escala inteira 10^-4. */
  readonly refundRateScale4: number | null;
  /** Valor devolvido em centavos inteiros. */
  readonly refundCents: number;
}

export interface ParsedTaxSlice {
  /** Alíquota nominal na escala inteira 10^-4 (1% = 10_000, 0,0001% = 1). */
  readonly nominalRateScale4: number;
  readonly deferral: ParsedDeferral | null;
  readonly refund: ParsedTaxRefund | null;
  readonly reduction: ParsedReduction | null;
  /** Valor do tributo declarado no XML em centavos inteiros. */
  readonly valueCents: number;
}

export interface ParsedPresumedCreditSlice {
  readonly rateScale4: number;
  readonly creditCents: number | null;
  readonly suspendedCreditCents: number | null;
}

export interface ParsedCredPresOper {
  readonly baseCents: number;
  readonly code: string;
  readonly ibs: ParsedPresumedCreditSlice | null;
  readonly cbs: ParsedPresumedCreditSlice | null;
}

export interface ParsedIbsCbsDetails {
  /** Base de cálculo em centavos inteiros (vBC). */
  readonly baseCents: number;
  /** Grupo gRedBC presente, mesmo vazio. */
  readonly hasBaseReduction: boolean;
  readonly baseReductionIbsCents: number;
  readonly baseReductionCbsCents: number;
  readonly ibsUf: ParsedTaxSlice;
  readonly ibsMun: ParsedTaxSlice;
  readonly ibsTotalCents: number;
  readonly cbs: ParsedTaxSlice;
  readonly hasTribRegular: boolean;
  readonly hasCbsTransition408: boolean;
  readonly hasCbsAlcZfm: boolean;
}

export type SpecialIbsCbsGroup =
  | "gIBSCBSMono"
  | "gTransfCred"
  | "gAjusteCompet"
  | "gTribSN"
  | "gCredPresIBSZFM"
  | "gTribRegular"
  | "gALCZFMCBS"
  | "indTransicao408"
  | "gEstornoCred"
  | "gTribCompraGov";

/** Estorno de crédito (gEstornoCred), no item ou em IBSCBSTot. */
export interface ParsedCreditReversal {
  readonly ibsCents: number;
  readonly cbsCents: number;
}

export interface ParsedIbsCbsGroup {
  readonly cst: string | null;
  readonly cClassTrib: string | null;
  readonly details: ParsedIbsCbsDetails | null;
  readonly credPresOper: ParsedCredPresOper | null;
  readonly specialGroups: readonly SpecialIbsCbsGroup[];
  readonly creditReversal?: ParsedCreditReversal | null;
  /** Tags fora do esquema oficial, com o caminho a partir de IBSCBS (ex.: "gIBSCBS/gNovo"). */
  readonly unrecognizedTags?: readonly string[];
}

export interface ParsedNfeItem {
  readonly itemNumber: number;
  readonly productCode: string | null;
  readonly description: string | null;
  /** CFOP do item (<prod>/<CFOP>), como informado no XML. */
  readonly cfop?: string | null;
  /** Código de produto da ANP (<prod>/<comb>/<cProdANP>), como informado no XML. */
  readonly anpProductCode?: string | null;
  readonly ibsCbs: ParsedIbsCbsGroup | null;
}

export interface ParsedIbsTotSlice {
  readonly deferralCents: number;
  readonly refundCents: number;
  readonly valueCents: number;
}

export interface ParsedIbsCbsTotals {
  /** Opcional a partir da NT 2025.002 v1.60/v1.61. */
  readonly baseCents: number | null;
  readonly ibs: {
    readonly uf: ParsedIbsTotSlice;
    readonly mun: ParsedIbsTotSlice;
    readonly totalCents: number;
    readonly presumedCreditCents: number;
    readonly suspendedPresumedCreditCents: number;
  } | null;
  readonly cbs: {
    readonly deferralCents: number;
    readonly refundCents: number;
    readonly totalCents: number;
    readonly presumedCreditCents: number;
    readonly suspendedPresumedCreditCents: number;
  } | null;
  readonly creditReversal?: ParsedCreditReversal | null;
  /** Grupos de total presentes que o núcleo reconhece, mas não confere. */
  readonly uncheckedGroups?: readonly ("gMono" | "gTribSN")[];
  /** Tags fora do esquema oficial, com o caminho a partir de IBSCBSTot. */
  readonly unrecognizedTags?: readonly string[];
}

export interface ParsedGovPurchase {
  readonly entityType: string | null;
  /** Redutor de compra governamental na escala inteira 10^-4 (0 a 1_000_000). */
  readonly reductionRateScale4: number;
  readonly operationType: string | null;
}

export interface ParsedNfeIssuer {
  /** CNPJ (14 posições, inclusive alfanumérico) ou CPF do emitente; null se fora do formato. */
  readonly taxId: string | null;
  /** Tipo do documento fiscal do emitente ("CNPJ" ou "CPF"). */
  readonly taxIdType: "CNPJ" | "CPF" | null;
  /** Razão social ou nome do emitente (<emit>/<xNome>), limitado a 60 caracteres. */
  readonly name: string | null;
  /** Código de Regime Tributário (<emit>/<CRT>), como informado no XML. */
  readonly taxRegimeCode?: string | null;
  /** Regime de apuração do IBS e da CBS (<emit>/<tpRegimeIBSCBS>), como informado no XML. */
  readonly ibsCbsRegimeType?: string | null;
}

export interface ParsedNfeDocumentMeta {
  readonly model: string;
  /** Chave de acesso, número e série são null quando ausentes ou fora do formato oficial. */
  readonly accessKey: string | null;
  readonly number: string | null;
  readonly series: string | null;
  /** Data de emissão YYYY-MM-DD extraída de dhEmi (ou null se ausente, ilegível ou inexistente). */
  readonly issuedAt: IsoDate | null;
  /** Ambiente de emissão (<ide>/<tpAmb>), como informado no XML: 1 é produção e 2, homologação. */
  readonly environmentType?: string | null;
  /** Finalidade de emissão (<ide>/<finNFe>), como informada no XML. */
  readonly issuePurpose?: string | null;
  /** Tipo de nota de débito (<ide>/<tpNFDebito>), como informado no XML. */
  readonly debitNoteType?: string | null;
  /** Tipo de nota de crédito (<ide>/<tpNFCredito>), como informado no XML. */
  readonly creditNoteType?: string | null;
  /** Dados do emitente (<emit>), quando presentes no XML. */
  readonly issuer?: ParsedNfeIssuer | null;
  readonly govPurchase: ParsedGovPurchase | null;
}

export interface ParsedNfe {
  readonly document: ParsedNfeDocumentMeta;
  readonly items: readonly ParsedNfeItem[];
  readonly totals: ParsedIbsCbsTotals | null;
}

export type RuleCode = "CR001" | "CR002" | "CR003" | "CR004" | "CR005" | "CR006" | "CR007";

export type FindingSeverity = "error" | "warning";

export interface SchemaProvenance {
  readonly packageVersion: string;
  readonly publishedAt: IsoDate;
  readonly sourceUrl: string;
  readonly sha256: string;
}

export interface OfficialTableProvenance {
  readonly sourceId: string;
  readonly documentVersion: string;
  readonly sourceUrl: string;
  readonly sourceSha256: string;
}

export interface LegalBasis {
  readonly legislation: string;
  readonly articles: readonly string[];
  readonly technicalNote: string;
  readonly schemaProvenance: SchemaProvenance;
  readonly officialTable?: OfficialTableProvenance;
}

export interface AuditFinding {
  readonly ruleCode: RuleCode;
  readonly severity: FindingSeverity;
  readonly itemNumber: number | null;
  readonly field: string;
  readonly message: string;
  readonly expected: string | null;
  readonly found: string | null;
  readonly expectedCents?: number;
  readonly foundCents?: number;
  readonly differenceCents?: number;
  readonly legalBasis: LegalBasis;
  /** O que fazer para corrigir, em linguagem de contador. */
  readonly action: string;
}

export type TaxName = "IBS" | "CBS";

export interface AuditNotice {
  readonly code: "NOT_CHECKED";
  readonly itemNumber: number | null;
  /** Tributo a que o aviso se restringe; ausente quando ele atinge o IBS e a CBS. */
  readonly tax?: TaxName;
  /**
   * Grupo não conferido. IBSCBS, gIBSCBS e gIBSCBSMono também indicam ausência com exigência
   * incerta (CR001); IBSCBS também indica grupo informado em NF-e de ajuste ou de MEI quando a
   * proibição é incerta;
   * gDevTrib indica devolução de tributo em nota anterior à proibição ou sem data válida;
   * naoReconhecido indica tags fora do esquema oficial, listadas na mensagem; dhEmi indica data
   * de emissão ausente ou inválida; pIBSUF, pIBSMun e pCBS indicam alíquota nominal diferente
   * da legal ou sem valor oficial a comparar; pRedutor indica redutor de compra governamental
   * diferente do fixado pelo Senado Federal; pDif indica percentual de diferimento, que não tem
   * valor oficial a comparar; gRedBC indica redução da base, que depende da nota de aquisição.
   */
  readonly group:
    | SpecialIbsCbsGroup
    | "cCredPres"
    | "IBSCBS"
    | "gIBSCBS"
    | "gDevTrib"
    | "naoReconhecido"
    | "dhEmi"
    | "pIBSUF"
    | "pIBSMun"
    | "pCBS"
    | "pRedutor"
    | "pDif"
    | "gRedBC";
  readonly message: string;
  /** O que conferir à mão; nunca manda corrigir. */
  readonly action: string;
}

export interface AuditSummary {
  readonly totalItems: number;
  readonly checkedItems: number;
  readonly findingsCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly noticesCount: number;
  readonly isValid: boolean;
}

/** Situação de um tributo na nota. "parcial": parte dele não foi conferida. */
export type TaxStatus =
  | "conforme"
  | "divergencia"
  | "divergencia_parcial"
  | "nao_conferido_parcial"
  | "nao_conferido";

/** Alíquotas distintas dos itens, em ordem crescente, na escala inteira 10^-4. */
export interface TaxRateSummary {
  /** No máximo três; distinctCount diz quantas são. */
  readonly values: readonly number[];
  readonly distinctCount: number;
}

/** Soma dos itens com gIBSCBS e situação de um tributo. */
export interface TaxSummary {
  readonly tax: TaxName;
  readonly status: TaxStatus;
  readonly itemCount: number;
  readonly recalculatedItemCount: number;
  /** Base informada na nota (vBC), em centavos. */
  readonly baseCents: bigint;
  /** Redução da base informada na nota (gRedBC), em centavos. */
  readonly baseReductionCents: bigint;
  /** IBS: UF e Município; CBS: uma só, sem rótulo. */
  readonly rates: readonly {
    readonly label: "UF" | "Município" | null;
    readonly nominal: TaxRateSummary;
    /** Alíquota efetiva informada; null quando nenhum item a tem diferente da nominal. */
    readonly effective: TaxRateSummary | null;
  }[];
  readonly deferralCents: bigint;
  readonly declaredCents: bigint;
  /** null quando algum item não foi recalculado. */
  readonly recalculatedCents: bigint | null;
}

export interface AuditResult {
  readonly coreVersion: string;
  readonly document: ParsedNfeDocumentMeta;
  readonly dataManifestVersion: number;
  readonly summary: AuditSummary;
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** Resumo do IBS e da CBS, nesta ordem. */
  readonly taxes: readonly TaxSummary[];
}
