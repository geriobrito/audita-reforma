/** Data calendário ISO-8601 no formato YYYY-MM-DD. */
export type IsoDate = string;

/**
 * Intervalo fechado de vigência [start, end]:
 * - `start` inclusivo (null = sem data inicial restritiva)
 * - `end` inclusivo (null = sem data final definida)
 */
export interface ValidityPeriod {
  readonly start: IsoDate | null;
  readonly end: IsoDate | null;
}

export type OfficialTableName = "cst" | "cClassTrib" | "cCredPres" | "pCBS" | "pRedutor";

export interface DataManifestEntry {
  readonly id: string;
  readonly table: OfficialTableName;
  readonly source: string;
  readonly sourceUrl: string;
  readonly documentVersion: string;
  readonly publishedAt: IsoDate;
  readonly collectedAt: IsoDate;
  readonly filename: string;
  readonly sheetName: string;
  readonly sizeBytes: number;
  readonly sourceSha256: string;
  readonly datasetSha256: string;
  readonly recordCount: number;
}

/** Parte do manifesto gerada a partir das planilhas oficiais. */
export interface TableManifest {
  readonly schemaVersion: 2;
  readonly entries: readonly DataManifestEntry[];
}

/** Ato publicado no Diário Oficial da União cujos valores foram transcritos à mão. */
export interface LegalActEntry {
  readonly id: string;
  readonly title: string;
  /** Edição, seção e página do Diário Oficial. */
  readonly publication: string;
  readonly publishedAt: IsoDate;
  readonly collectedAt: IsoDate;
  readonly sourceUrl: string;
  readonly sizeBytes: number;
  readonly sourceSha256: string;
}

/** Trecho de lei transcrito, lido da página consolidada do Planalto. */
export interface LegalExcerptEntry {
  readonly id: string;
  readonly title: string;
  /** Página da lei, com a âncora do trecho. */
  readonly sourceUrl: string;
  readonly publishedAt: IsoDate;
  readonly collectedAt: IsoDate;
  /**
   * SHA-256 do texto do trecho, e não da página, que muda a cada acesso. O texto é a tabela inteira do
   * anexo, com o cabeçalho e uma linha por item: espaços seguidos viram um, as células são separadas
   * por " | " e as linhas, por "\n". No artigo, é o texto do inciso.
   */
  readonly excerptSha256: string;
  /** SHA-256 canônico dos itens da lista gerada. */
  readonly datasetSha256: string;
  readonly recordCount: number;
}

export interface DataManifest extends TableManifest {
  readonly legalActs: readonly LegalActEntry[];
  readonly legalExcerpts: readonly LegalExcerptEntry[];
}

export interface SourcedRecord {
  readonly sourceId: string;
}

/** Linha da tabela oficial de alíquotas da CBS (IT 2026.002), uma por ano. */
export interface CbsRateEntry extends SourcedRecord {
  readonly year: number;
  /** Alíquota em pontos-base inteiros (90 = 0,9%), ou null se a tabela não traz número para o ano. */
  readonly rateBps: number | null;
  /** Texto oficial bruto da célula "Alíquota". */
  readonly rateText: string;
  /** Texto oficial da coluna "Base Legal", ou null se a célula vier vazia. */
  readonly legalBasis: string | null;
  /** Coluna "Data de atualização", ou null se a célula vier vazia. */
  readonly sourceUpdatedAt: IsoDate | null;
  readonly validity: ValidityPeriod;
}

/** Linha da tabela oficial do redutor de compras governamentais da CBS (IT 2026.005), uma por ano. */
export interface GovPurchaseReductionEntry extends SourcedRecord {
  readonly year: number;
  /** Redutor em pontos-base inteiros (3970 = 39,7%), ou null se a tabela não traz número. */
  readonly reductionBps: number | null;
  /** Texto oficial bruto da célula "Redutor para compras governamentais". */
  readonly reductionText: string;
  readonly legalBasis: string | null;
  readonly sourceUpdatedAt: IsoDate | null;
  /** O ano de início, até 31/12: o redutor é fixado por exercício (LC 214/2025, arts. 370 e 472). */
  readonly validity: ValidityPeriod;
}

/** Valores que o Senado Federal fixa por exercício para a CBS (LC 214/2025, arts. 14, 18 e 370). */
export interface CbsReferenceEntry extends SourcedRecord {
  /** Alíquota de referência em pontos-base inteiros (1050 = 10,5%). */
  readonly referenceRateBps: number;
  /** Redutor das compras governamentais em pontos-base inteiros (3970 = 39,7%). */
  readonly govPurchaseReductionBps: number;
  readonly validity: ValidityPeriod;
}

/** Serviço de uma lista da LC 214/2025, com o texto da lei. */
export interface NbsListItem {
  readonly item: string;
  readonly description: string;
  /** Códigos como estão na lei; vazio quando ela não traz a NBS do serviço. */
  readonly nbs: readonly string[];
}

/** NBS dos serviços a que a lei dá a redução de um cClassTrib. */
export interface NbsListEntry extends SourcedRecord {
  readonly classTribs: readonly string[];
  /** Artigo da LC 214/2025 que dá a redução. */
  readonly article: string;
  /** Anexo com a lista; null quando a NBS está no próprio artigo. */
  readonly annex: string | null;
  /**
   * closed: todo serviço da lista tem NBS, e código fora dela não combina com o cClassTrib. partial: há
   * serviço sem NBS, então código fora da lista não prova nada.
   */
  readonly coverage: "closed" | "partial";
  readonly validity: ValidityPeriod;
  readonly items: readonly NbsListItem[];
}

export interface CstFlags {
  readonly requiresTaxation: boolean;
  readonly monophasic: boolean;
  readonly rateReduction: boolean;
  readonly deferral: boolean;
  readonly creditTransfer: boolean;
  readonly presumedCreditIbsZfm: boolean;
  readonly competenceAdjustment: boolean;
  readonly baseReduction: boolean;
}

export interface CstEntry extends SourcedRecord {
  readonly code: string;
  readonly description: string;
  readonly flags: CstFlags;
  readonly validity: ValidityPeriod;
}

export interface ClassTribFlags {
  readonly regularTaxation: boolean;
  readonly presumedCredit: boolean;
  readonly baseReduction: boolean;
  readonly monophasicStandard: boolean;
  readonly monophasicRetention: boolean;
  readonly monophasicRetained: boolean;
  readonly biofuelDifference: boolean;
  readonly creditReversal: boolean;
}

export interface ClassTribLegalBasis {
  readonly lc214Article: string | null;
  readonly lc214Text: string | null;
  readonly cbsRegulation: string | null;
  readonly ibsRegulation: string | null;
  readonly annex: string | null;
  readonly legislationUrl: string | null;
}

export interface ClassTribDocuments {
  readonly nfe: boolean;
  readonly nfce: boolean;
  readonly cte: boolean;
  readonly cteos: boolean;
  readonly bpe: boolean;
  readonly bpeta: boolean;
  readonly bpetm: boolean;
  readonly nf3e: boolean;
  readonly nfse: boolean;
  readonly nfseVia: boolean;
  readonly nfcom: boolean;
  readonly nfag: boolean;
  readonly nfgas: boolean;
  readonly nfeAbi: boolean;
  readonly dere: boolean;
  readonly dir: boolean;
  readonly duimp: boolean;
}

export interface ClassTribEntry extends SourcedRecord {
  readonly code: string;
  readonly cst: string;
  readonly name: string;
  readonly description: string;
  readonly rateType: string;
  /** Redução da alíquota de IBS em pontos-base inteiros (0 a 10000; 100 = 1%). */
  readonly reductionIbsBps: number;
  /** Redução da alíquota de CBS em pontos-base inteiros (0 a 10000; 100 = 1%). */
  readonly reductionCbsBps: number;
  readonly flags: ClassTribFlags;
  readonly legalBasis: ClassTribLegalBasis;
  readonly documents: ClassTribDocuments;
  readonly simplesNacionalGrossRevenueType: number | null;
  readonly donationType: number | null;
  readonly validity: ValidityPeriod;
  readonly sourceUpdatedAt: IsoDate | null;
}

export interface CredPresDocuments {
  readonly nfe: boolean;
  readonly nfce: boolean;
  readonly cte: boolean;
  readonly nfse: boolean;
}

export interface CredPresEntry extends SourcedRecord {
  readonly code: string;
  readonly description: string;
  readonly lc214Reference: string;
  readonly appropriatesViaInvoice: boolean;
  readonly appropriatesViaEvent: boolean;
  readonly deductsFromTotal: boolean | null;
  readonly appliesToCbs: boolean;
  readonly appliesToIbs: boolean;
  readonly requiresPaymentDeclaration: boolean;
  readonly cbsRateType: string | null;
  readonly ibsRateType: string | null;
  /** Texto oficial bruto da célula pAliqCredPresCBS. */
  readonly cbsRateRule: string | null;
  /** Texto oficial bruto da célula pAliqCredPresIBS. */
  readonly ibsRateRule: string | null;
  /** Alíquota fixa única de CBS em pontos-base inteiros (ex.: 700 = 7%), ou null se não for fixa e inequívoca. */
  readonly cbsFixedRateBps: number | null;
  /** Alíquota fixa única de IBS em pontos-base inteiros (ex.: 750 = 7,5%), ou null se não for fixa e inequívoca. */
  readonly ibsFixedRateBps: number | null;
  readonly ibsTransitionReduction: string | null;
  readonly referencedClassTrib: string | null;
  readonly documents: CredPresDocuments;
  readonly validity: {
    readonly cbs: ValidityPeriod;
    readonly ibs: ValidityPeriod;
  };
}
