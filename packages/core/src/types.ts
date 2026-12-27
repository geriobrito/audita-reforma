import type { IsoDate } from "@audita-reforma/dados";
import type { ContextConfirmation } from "./context/confirmations.js";
import type { ContextAnswer, QuestionId } from "./context/questions.js";

/** Confirmações do usuário sobre o que o XML não traz (docs/contexto-confirmado.md). */
export interface AuditOptions extends ParseOptions {
  /** Respostas do usuário para o lote. Sem elas, o resultado é o de sempre. */
  readonly confirmations?: readonly ContextConfirmation[];
  /** Identificação da nota no lote, usada pelas respostas dadas por nota. */
  readonly noteId?: string;
}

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

/** Percentual e valor de um tributo no Simples Nacional, como declarados na nota. */
export interface ParsedSimplesTaxSlice {
  /** Alíquota efetiva declarada, na escala inteira 10^-4. */
  readonly rateScale4: number;
  readonly valueCents: number;
}

/** IBS e CBS devidos no Simples Nacional (gTribSN do item, NT 2026.005 v1.01). */
export interface ParsedSimplesTaxes {
  /** null quando gIBSSN, opcional no esquema, não foi informado. */
  readonly ibs: ParsedSimplesTaxSlice | null;
  readonly cbs: ParsedSimplesTaxSlice;
}

/** Totais de IBS e CBS do Simples Nacional (gTribSN de IBSCBSTot). */
export interface ParsedSimplesTotals {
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
  /** Conteúdo de gTribSN; ausente ou null quando o grupo não foi informado. */
  readonly simplesTaxes?: ParsedSimplesTaxes | null;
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
  /** Código de atividade do Simples Nacional (<prod>/<cAtivSN>), como informado no XML. */
  readonly simplesActivityCode?: string | null;
  readonly ibsCbs: ParsedIbsCbsGroup | null;
}

export interface ParsedIbsTotSlice {
  readonly deferralCents: number;
  readonly refundCents: number;
  readonly valueCents: number;
}

export interface ParsedIbsCbsTotals {
  /** Opcional a partir da NT 2025.002 v1.60. */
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
  /** Conteúdo de gTribSN; ausente ou null quando o grupo não foi informado. */
  readonly simplesTaxes?: ParsedSimplesTotals | null;
  /** Grupos de total presentes que o núcleo reconhece, mas não confere. */
  readonly uncheckedGroups?: readonly "gMono"[];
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

/** Documento fiscal conferido. A NFS-e é a do padrão nacional. */
export type DocumentType = "NF-e" | "NFS-e";

export interface ParsedNfeDocumentMeta {
  /** Ausente equivale a "NF-e". */
  readonly documentType?: DocumentType;
  /** Modelo do documento; vazio na NFS-e, que não tem modelo. */
  readonly model: string;
  /** Chave de acesso, número e série são null quando ausentes ou fora do formato oficial. */
  readonly accessKey: string | null;
  readonly number: string | null;
  readonly series: string | null;
  /** Data de emissão YYYY-MM-DD extraída de dhEmi (ou null se ausente, ilegível ou inexistente). */
  readonly issuedAt: IsoDate | null;
  /** Data de saída ou entrada da mercadoria (<ide>/<dhSaiEnt>); null se ausente ou inválida. */
  readonly movedAt?: IsoDate | null;
  /** Previsão de entrega (<ide>/<dPrevEntrega>); null se ausente ou inválida. */
  readonly expectedDeliveryAt?: IsoDate | null;
  /** Data de competência da NFS-e (dCompet), que define a alíquota. Ausente na NF-e. */
  readonly competenceDate?: IsoDate | null;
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

/** Alíquota, redução e valor de um tributo da NFS-e, calculados pelo sistema emissor. */
export interface ParsedNfseTaxSlice {
  readonly nominalRateScale4: number;
  /** Percentual de redução (pRedAliq); null quando não informado. */
  readonly reductionRateScale4: number | null;
  readonly effectiveRateScale4: number;
  readonly deferralCents: number;
  readonly valueCents: number;
}

/** Valores de IBS e CBS da NFS-e (infNFSe/IBSCBS). */
export interface ParsedNfseTaxes {
  readonly baseCents: number;
  readonly ibsUf: ParsedNfseTaxSlice;
  readonly ibsMun: ParsedNfseTaxSlice;
  readonly cbs: ParsedNfseTaxSlice;
  readonly ibsTotalCents: number;
}

/** O que o emitente declarou sobre IBS e CBS (infDPS/IBSCBS). */
export interface ParsedNfseDeclaration {
  readonly cst: string | null;
  readonly cClassTrib: string | null;
  readonly hasDeferral: boolean;
  readonly hasRegularTaxation: boolean;
  /** Campo indZFMALC, da NT 007, que os esquemas em produção não têm. */
  readonly hasFreeTradeZoneFlag: boolean;
}

export interface ParsedNfsePisCofins {
  readonly cst: string | null;
  readonly pisCents: number | null;
  readonly cofinsCents: number | null;
  readonly retentionType: string | null;
}

/** Valores da NFS-e que formam a base de cálculo e o total. */
export interface ParsedNfseAmounts {
  readonly serviceCents: number;
  readonly unconditionalDiscountCents: number;
  /** null quando a nota não informa o ISS. */
  readonly issCents: number | null;
  /** Tributação do ISS (tribISSQN), como informada: 1 é operação tributável. */
  readonly issTaxationType: string | null;
  readonly pisCofins: ParsedNfsePisCofins | null;
  /** Há dedução, redução, repasse, reembolso ou outro ajuste da base. */
  readonly hasBaseAdjustment: boolean;
  readonly netCents: number;
}

/** Conteúdo tributário da NFS-e, lido só nos leiautes 1.01 e 1.02. */
export interface ParsedNfseContent {
  readonly declaration: ParsedNfseDeclaration | null;
  /** O grupo calculado pelo sistema (infNFSe/IBSCBS) foi informado. */
  readonly hasCalculatedGroup: boolean;
  /** null quando o grupo calculado não traz base, alíquotas e valores. */
  readonly taxes: ParsedNfseTaxes | null;
  /** Só parte da base, das alíquotas e dos valores foi informada. */
  readonly hasIncompleteTaxes: boolean;
  /** Crédito presumido declarado pelo emitente ou calculado pelo sistema. */
  readonly hasPresumedCredit: boolean;
  /** Total da nota (vTotNF); null quando não há grupo calculado. */
  readonly totalCents: number | null;
  readonly amounts: ParsedNfseAmounts;
  /** Tags fora do esquema oficial, com o caminho a partir de infNFSe ou de infDPS. */
  readonly unrecognizedTags: readonly string[];
}

/** NFS-e do padrão nacional. Os códigos vêm como informados no XML. */
export interface ParsedNfse {
  readonly document: ParsedNfeDocumentMeta;
  /** Versão do leiaute; null quando não é a 1.01 nem a 1.02. */
  readonly layout: "1.01" | "1.02" | null;
  /** Tipo de emissão (tpEmis): 1 é emissão direta no padrão nacional. */
  readonly emissionType: string | null;
  /** Situação da nota (cStat): 100 é NFS-e gerada. */
  readonly statusCode: string | null;
  /** Quem emitiu (tpEmit): 1 é o prestador. */
  readonly issuerRole: string | null;
  /** Opção pelo Simples Nacional (opSimpNac): 1 é não optante. */
  readonly simplesOption: string | null;
  /** Finalidade (finNFSe): 0 é nota regular; null quando não informada. */
  readonly purpose: string | null;
  /** Código de tributação nacional (cTribNac): item, subitem e desdobro. */
  readonly serviceCode: string | null;
  /** NBS do serviço (cNBS), com nove dígitos; null quando ausente ou fora do formato oficial. */
  readonly nbsCode?: string | null;
  readonly hasIntermediary: boolean;
  readonly isGovPurchase: boolean;
  /** null quando o leiaute não é conhecido. */
  readonly content: ParsedNfseContent | null;
}

/** CR001 a CR007 conferem a NF-e; CR101 a CR109, a NFS-e nacional. */
export type RuleCode =
  | "CR001"
  | "CR002"
  | "CR003"
  | "CR004"
  | "CR005"
  | "CR006"
  | "CR007"
  | "CR101"
  | "CR102"
  | "CR103"
  | "CR104"
  | "CR105"
  | "CR106"
  | "CR107"
  | "CR108"
  | "CR109";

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

/**
 * Situação da rejeição na data de emissão da nota. active: em produção. inactive: ainda não estava em
 * produção. undated: sem data para comparar, da regra ou da nota. conflicting: as fontes oficiais se
 * contradizem sobre ela.
 */
export type RejectionStatus = "active" | "inactive" | "undated" | "conflicting";

/** Rejeição que uma fonte oficial prevê para o que o achado aponta. */
export interface FindingRejection {
  /** Número da SEFAZ ("1041") ou regra do Anexo I da NFS-e ("E1553"). */
  readonly code: string;
  /** Regra da nota técnica ("UB35-10"); null na NFS-e, em que o código já a identifica. */
  readonly rule: string | null;
  /** Documento e versão que a preveem. */
  readonly source: string;
  readonly status: RejectionStatus;
  /** Entrada em produção (AAAA-MM-DD); null quando a fonte não traz uma data certa. */
  readonly productionSince: IsoDate | null;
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
  /** Ausente quando não foi encontrada rejeição para o achado. */
  readonly rejection?: FindingRejection;
  /** Perguntas de que o achado dependeu. Ausente quando ele não depende de confirmação do usuário. */
  readonly confirmedBy?: readonly QuestionId[];
}

export type TaxName = "IBS" | "CBS";

/** Campos que só aparecem em avisos da NFS-e. */
export type NfseNoticeGroup =
  | "versao"
  | "opSimpNac"
  | "dCompet"
  | "tpEmis"
  | "cStat"
  | "tpEmit"
  | "finNFSe"
  | "tpEnteGov"
  | "cTribNac"
  | "cClassTrib"
  | "cNBS"
  | "vBC"
  | "indZFMALC";

/**
 * Natureza do aviso. warning: algo na nota contraria uma orientação ou não combina, sem base para
 * erro. unchecked: faltou dado ou fonte para conferir, o que não diz nada contra a nota.
 */
export type NoticeKind = "warning" | "unchecked";

export interface AuditNotice {
  readonly code: "NOT_CHECKED";
  /** Ausente vale "unchecked"; leia com getNoticeKind. */
  readonly kind?: NoticeKind;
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
   * No Simples Nacional: gTribSN indica o grupo não conferido, ausente com exigência incerta ou
   * informado sem que a NT o preveja, como gIBSCBS; cAtivSN, o código de atividade;
   * tpRegimeIBSCBS, regime que não combina com o CRT; dhEmi, também datas em lados diferentes do
   * início da obrigação; e vBC, a base do optante com regime regular.
   * Com contexto confirmado: CRT, na NF-e, e opSimpNac e vBC, na NFS-e, também indicam que a resposta
   * do usuário contradiz a nota.
   * Só na NFS-e, salvo vBC: versao, opSimpNac, dCompet, tpEmis, cStat, tpEmit, finNFSe, tpEnteGov, cTribNac e
   * cClassTrib indicam por que a nota ficou fora da conferência; cNBS, a NBS que não pôde ser comparada
   * com o cClassTrib; vBC, a base não conferida; e indZFMALC, a CBS de operação com a Zona Franca de Manaus ou área de livre comércio.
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
    | "gRedBC"
    | "cAtivSN"
    | "tpRegimeIBSCBS"
    | "CRT"
    | NfseNoticeGroup;
  readonly message: string;
  /** O que conferir à mão; nunca manda corrigir. */
  readonly action: string;
  /** Como em AuditFinding. */
  readonly confirmedBy?: readonly QuestionId[];
}

/** Confirmação do usuário que atinge a nota, com o efeito dela na conferência. */
export interface AppliedConfirmation {
  readonly question: QuestionId;
  /** "Não sei" não aparece: é o mesmo que não responder. */
  readonly answer: Exclude<ContextAnswer, "unknown">;
  /** issuerPeriod: respondida para o emitente e o período. note: respondida para a nota. */
  readonly reach: "issuerPeriod" | "note";
  /**
   * applied: resolveu a dúvida da pergunta, embora outra ainda possa impedir a conferência. conflict:
   * contradiz o XML, que prevalece. no_effect: não mudou a conferência da nota.
   */
  readonly effect: "applied" | "conflict" | "no_effect";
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

/**
 * Situação de um tributo na nota. "parcial": parte dele não foi conferida. "aviso": foi todo conferido,
 * sem erro, mas com aviso.
 */
export type TaxStatus =
  | "conforme"
  | "aviso"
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
  /** Confirmações do usuário que atingem a nota. Ausente sem confirmação. */
  readonly confirmations?: readonly AppliedConfirmation[];
}
