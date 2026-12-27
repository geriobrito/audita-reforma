import { getManifest } from "@audita-reforma/dados";
import type { IsoDate, OfficialTableName } from "@audita-reforma/dados";
import type { LegalBasis, OfficialTableProvenance, SchemaProvenance } from "../types.js";
import { isInPostponedPeriod } from "./postponement.js";
import { isInPeriod } from "./registry/periods.js";
import { SOURCES } from "./registry/sources.js";

/**
 * Proveniência do esquema XML oficial da NF-e consultado para o parser e as regras do núcleo.
 */
export const NFE_SCHEMA_PROVENANCE: SchemaProvenance = {
  packageVersion: "PL_010i v1.03 (NT 2025.002 v1.60 / NT 2026.011 v1.00)",
  publishedAt: "2026-12-21",
  sourceUrl: SOURCES.nfeSchema.url,
  sha256: SOURCES.nfeSchema.sha256,
};

export const LC_CONSOLIDATED =
  "LC 214/2025 (com redação consolidada pela LC 227/2026, de 13/01/2026, art. 174)";

function getOfficialTableProvenance(
  table: OfficialTableName,
): OfficialTableProvenance | undefined {
  const entry = getManifest().entries.find((item) => item.table === table);
  if (!entry) {
    return undefined;
  }
  return {
    sourceId: entry.id,
    documentVersion: entry.documentVersion,
    sourceUrl: entry.sourceUrl,
    sourceSha256: entry.sourceSha256,
  };
}

/** Nome do ato transcrito em packages/dados. */
export function findLegalActTitle(id: string): string {
  const act = getManifest().legalActs.find((item) => item.id === id);
  if (!act) {
    throw new Error(`Ato não encontrado no manifesto: ${id}`);
  }
  return act.title;
}

/**
 * Fundamentação da CR001. O art. 348, §§ 3º e 4º, só alcança fatos geradores de 2026: com a data
 * de emissão informada, é citado apenas nesse ano; sem data (catálogo de regras), é citado sempre.
 */
export function buildCr001LegalBasis(
  issuedAt?: IsoDate,
  reference: Cr001BasisReference = {},
): LegalBasis {
  const articles = [
    "LC 214/2025, art. 60, caput, §§ 2º, 3º e 6º",
    "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
    "Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, I e §§ 1º a 4º (§ 1º com redação do Ato Conjunto RFB/CGIBS nº 27/2026)",
  ];
  if (issuedAt === undefined || isInPeriod("testYear", issuedAt)) {
    articles.push(
      "LC 214/2025, art. 348, §§ 3º e 4º (fatos geradores de 2026: em caso de auto de infração, intimação para suprir a omissão em 60 dias; atendê-la extingue a penalidade)",
    );
  }
  if (reference.citesIndividualStart === true) {
    articles.push(
      "Decreto nº 12.955/2026, art. 115, § 3º (incluído pelo Decreto nº 13.075/2026: pessoa física obrigada desde 01/01/2027, na CBS)",
      "Resolução CGIBS nº 6/2026, art. 617, IV (redação da Resolução CGIBS nº 13/2026: a mesma data, no IBS)",
    );
  }
  const basis: LegalBasis = {
    legislation: LC_CONSOLIDATED,
    articles,
    technicalNote:
      "NT 2025.002 v1.62 — Grupo UB (det/imposto/IBSCBS), regras de presença dos grupos (UB12, UB13, UB68, UB82a, UB112, UB116 e UB131); NT 2026.005 v1.01",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
  return applyTableReference(basis, reference);
}

/** Fundamentação da CR001 quando o próprio grupo IBSCBS é indevido (NF-e de ajuste). */
export function buildUndueIbsCbsLegalBasis(): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, § 1º (o valor de IBS e CBS consignado no documento fiscal constitui confissão do valor devido)",
      "LC 214/2025, art. 60, §§ 3º e 6º (forma, conteúdo e idoneidade do documento fiscal eletrônico)",
    ],
    technicalNote: "NT 2025.002 v1.62, regra UB12-05 (rejeição 1307)",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
}

/** Fundamentação da CR001 quando falta gTribSN na NF-e do optante pelo Simples Nacional. */
export function buildSimplesGroupLegalBasis(): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, §§ 3º e 6º (forma, conteúdo e idoneidade do documento fiscal eletrônico)",
      "Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º (redação do Ato Conjunto RFB/CGIBS nº 27/2026: NF-e do optante pelo Simples Nacional sem regime regular de IBS e CBS desde 01/03/2027)",
      "Resolução CGSN nº 140/2018, art. 59, § 4º (a nota do optante informa os percentuais e os valores do crédito de IBS e CBS)",
      "LC 123/2006, art. 23, § 2º (a nota do optante informa a alíquota do crédito)",
    ],
    technicalNote: "NT 2026.005 v1.01, item 2.3",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
}

export function buildCr002LegalBasis(): LegalBasis {
  const officialTable = getOfficialTableProvenance("cst");
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, caput, §§ 3º e 6º",
      "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.62 e IT 2025.002 v1.80 — Tabela CST IBS/CBS",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
    ...(officialTable ? { officialTable } : {}),
  };
}

export function buildCr003LegalBasis(specificArticle?: string | null): LegalBasis {
  const officialTable = getOfficialTableProvenance("cClassTrib");
  const articles = [
    "LC 214/2025, art. 60, caput, §§ 3º e 6º",
    "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
  ];
  if (specificArticle) {
    articles.push(`LC 214/2025, ${specificArticle}`);
  }
  return {
    legislation: LC_CONSOLIDATED,
    articles,
    technicalNote: "NT 2025.002 v1.62 e IT 2025.002 v1.80 — Tabela cClassTrib IBS/CBS",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
    ...(officialTable ? { officialTable } : {}),
  };
}

/** Tabela oficial e artigo específico que fundamentam um achado, além da base geral da regra. */
export interface RuleTableReference {
  readonly officialTable?: OfficialTableName;
  readonly specificArticle?: string | null;
}

export interface Cr001BasisReference extends RuleTableReference {
  /** Cita o início da obrigação da pessoa física, que ressalva a falta do grupo em 2026. */
  readonly citesIndividualStart?: boolean;
}

function applyTableReference(basis: LegalBasis, reference: RuleTableReference): LegalBasis {
  const officialTable = reference.officialTable
    ? getOfficialTableProvenance(reference.officialTable)
    : undefined;
  return {
    ...basis,
    articles: reference.specificArticle
      ? [...basis.articles, `LC 214/2025, ${reference.specificArticle}`]
      : basis.articles,
    ...(officialTable ? { officialTable } : {}),
  };
}

/** O que determina os artigos citados em um achado da CR004 ou da CR005. */
export interface TaxLegalReference extends RuleTableReference {
  /** Data de emissão, ou null quando a nota não tem uma válida. */
  readonly issuedAt?: IsoDate | null;
  /** Artigo que fixa a alíquota nominal usada no cálculo; null se ela não é a da lei. */
  readonly nominalRateArticle?: string | null;
  /** O achado envolve redução de alíquota de regime diferenciado ou específico. */
  readonly hasReduction?: boolean;
  /** O achado envolve o redutor de compra governamental. */
  readonly hasGovReduction?: boolean;
  /** Número do artigo do crédito presumido deduzido de vIBS. */
  readonly deductedCreditArticle?: string | null;
  /** Diferença (encontrado − esperado) no valor do imposto; ausente em achado de outro campo. */
  readonly differenceCents?: number;
}

/** Artigos da LC 214/2025, conferidos no texto consolidado com a redação da LC 227/2026. */
export const TAX_ARTICLES = {
  reduction:
    "LC 214/2025, art. 16, parágrafo único (redução de alíquota dos regimes diferenciados e específicos; redação dada pela LC 227/2026)",
  reduction2026:
    'LC 214/2025, art. 348, III, "a" (fatos geradores de 2026: as alíquotas dos arts. 343 e 346 são aplicadas com a respectiva redução)',
  ibsReduction2027:
    "LC 214/2025, art. 344, parágrafo único, I (fatos geradores de 2027 e 2028: as alíquotas do IBS são aplicadas com a respectiva redução)",
  cbsReduction2027:
    "LC 214/2025, art. 347, § 1º, I (fatos geradores de 2027 e 2028: a diminuição de 0,1 ponto percentual da CBS é proporcional nas operações com alíquota reduzida)",
  govReduction:
    "LC 214/2025, art. 472, caput e I (redutor de alíquota em compra governamental a partir de 2027; redação dada pela LC 227/2026)",
  govDestination:
    "LC 214/2025, arts. 372 e 473 (compra governamental em 2027 e 2028: o IBS fica todo com o ente comprador e, na compra da União, é somado à CBS; exceção no art. 473, § 2º)",
  buyerCredit:
    "LC 214/2025, art. 47, § 2º, I (o crédito do adquirente corresponde ao débito destacado no documento fiscal e extinto)",
  declaration:
    "LC 214/2025, art. 60, § 1º (caráter declaratório e confissão do valor consignado)",
  waiver2026:
    "LC 214/2025, art. 348, § 1º (fatos geradores de 2026: recolhimento dispensado para quem cumpre as obrigações acessórias)",
  penalty:
    "LC 214/2025, art. 341-F, I e § 3º (tributo declarado a menor e não pago: em lançamento de ofício, multa de 75%, ou de 50% se o bem ou serviço, as quantidades e o valor da operação foram descritos corretamente; incluído pela LC 227/2026)",
} as const;

export const NOMINAL_RATE_ARTICLES: Readonly<Record<string, string>> = {
  "art. 343": "LC 214/2025, art. 343 (alíquota do IBS em 2026: 0,1% estadual)",
  "art. 344": "LC 214/2025, art. 344 (alíquota do IBS em 2027 e 2028: 0,05% estadual e 0,05% municipal)",
  "art. 346": "LC 214/2025, art. 346 (alíquota da CBS em 2026: 0,9%)",
  "art. 347":
    "LC 214/2025, art. 347, com a Resolução do Senado Federal nº 61, de 2026, art. 1º (alíquota da CBS em 2027: 10,4%, que é a de referência, de 10,5%, menos 0,1 ponto percentual)",
};

const DEDUCTED_CREDIT_ARTICLES: Readonly<Record<string, string>> = {
  "171":
    "LC 214/2025, art. 171, § 2º (crédito presumido de bem móvel usado, deduzido do imposto devido na revenda)",
  "444":
    "LC 214/2025, art. 444, § 2º (crédito presumido na Zona Franca de Manaus, deduzido do IBS da importação)",
  "462":
    "LC 214/2025, art. 462, § 2º (crédito presumido em Área de Livre Comércio, deduzido do IBS da importação)",
};

function listTaxArticles(tax: "IBS" | "CBS", reference: TaxLegalReference): readonly string[] {
  const { nominalRateArticle, deductedCreditArticle, differenceCents } = reference;
  const issuedAt = reference.issuedAt ?? null;
  const isTestYear = isInPeriod("testYear", issuedAt);
  // No bimestre adiado não se citam as regras de 2027 (arts. 344, 347 e 472) nem a multa.
  const isPostponed = issuedAt !== null && isInPostponedPeriod(issuedAt);
  const articles: string[] = [];

  if (nominalRateArticle) {
    articles.push(NOMINAL_RATE_ARTICLES[nominalRateArticle] ?? `LC 214/2025, ${nominalRateArticle}`);
  }
  if (reference.hasReduction) {
    articles.push(TAX_ARTICLES.reduction);
    if (isTestYear) {
      articles.push(TAX_ARTICLES.reduction2026);
    } else if (!isPostponed && isInPeriod("transitionYears", issuedAt)) {
      articles.push(tax === "IBS" ? TAX_ARTICLES.ibsReduction2027 : TAX_ARTICLES.cbsReduction2027);
    }
  }
  if (reference.hasGovReduction && !isPostponed && isInPeriod("since2027", issuedAt)) {
    articles.push(TAX_ARTICLES.govReduction);
  }
  if (deductedCreditArticle) {
    articles.push(
      DEDUCTED_CREDIT_ARTICLES[deductedCreditArticle] ??
        `LC 214/2025, art. ${deductedCreditArticle} (crédito presumido)`,
    );
  }
  if (differenceCents !== undefined) {
    articles.push(TAX_ARTICLES.buyerCredit);
  }
  articles.push(TAX_ARTICLES.declaration);
  if (differenceCents !== undefined && isTestYear) {
    articles.push(TAX_ARTICLES.waiver2026);
  }
  // Os primeiros fatos geradores são de 2026: não há tributo a declarar em nota anterior.
  const isBeforeTax = issuedAt !== null && !isInPeriod("lawEffective", issuedAt);
  if (differenceCents !== undefined && differenceCents < 0 && !isBeforeTax && !isPostponed) {
    articles.push(TAX_ARTICLES.penalty);
  }
  return articles;
}

/** Tudo o que a regra pode citar, para o catálogo de regras (sem um achado específico). */
const CR004_CATALOG_ARTICLES: readonly string[] = [
  NOMINAL_RATE_ARTICLES["art. 346"]!,
  NOMINAL_RATE_ARTICLES["art. 347"]!,
  TAX_ARTICLES.reduction,
  TAX_ARTICLES.reduction2026,
  TAX_ARTICLES.cbsReduction2027,
  TAX_ARTICLES.govReduction,
  TAX_ARTICLES.buyerCredit,
  TAX_ARTICLES.declaration,
  TAX_ARTICLES.waiver2026,
  TAX_ARTICLES.penalty,
];
const CR005_CATALOG_ARTICLES: readonly string[] = [
  NOMINAL_RATE_ARTICLES["art. 343"]!,
  NOMINAL_RATE_ARTICLES["art. 344"]!,
  TAX_ARTICLES.reduction,
  TAX_ARTICLES.reduction2026,
  TAX_ARTICLES.ibsReduction2027,
  TAX_ARTICLES.govReduction,
  ...Object.values(DEDUCTED_CREDIT_ARTICLES),
  TAX_ARTICLES.buyerCredit,
  TAX_ARTICLES.declaration,
  TAX_ARTICLES.waiver2026,
  TAX_ARTICLES.penalty,
];

/**
 * Fundamentação da CR004. Com referência, cita só o que sustenta aquele achado; sem ela
 * (catálogo de regras), reúne tudo o que a regra pode citar.
 */
export function buildCr004LegalBasis(reference?: TaxLegalReference): LegalBasis {
  const basis: LegalBasis = {
    legislation: LC_CONSOLIDATED,
    articles: reference ? listTaxArticles("CBS", reference) : CR004_CATALOG_ARTICLES,
    technicalNote: "NT 2025.002 v1.62 — Cálculo de gCBS (gRed, gDif, gDevTrib e vCBS)",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
  return applyTableReference(basis, reference ?? {});
}

/** Fundamentação da CR005, com o mesmo critério da CR004. */
export function buildCr005LegalBasis(reference?: TaxLegalReference): LegalBasis {
  const basis: LegalBasis = {
    legislation: LC_CONSOLIDATED,
    articles: reference ? listTaxArticles("IBS", reference) : CR005_CATALOG_ARTICLES,
    technicalNote: "NT 2025.002 v1.62 — Cálculo de gIBSUF, gIBSMun (gRed, gDif, gDevTrib e valores) e vIBS",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
  return applyTableReference(basis, reference ?? {});
}

/** O que fundamenta um achado da CR007. */
export interface NominalRateReference {
  readonly tax: "IBS" | "CBS";
  /** Artigo que fixa a alíquota, ou null quando a NT exige alíquota zero no item. */
  readonly article: string | null;
  /** Regra da NT que confere a alíquota. */
  readonly rule: string;
}

/** Fundamentação da CR007, com o mesmo critério da CR004: sem referência, tudo o que pode citar. */
export function buildCr007LegalBasis(reference?: NominalRateReference): LegalBasis {
  const rateArticles = reference
    ? reference.article === null
      ? []
      : [NOMINAL_RATE_ARTICLES[reference.article] ?? `LC 214/2025, ${reference.article}`]
    : [
        ...Object.values(NOMINAL_RATE_ARTICLES),
        TAX_ARTICLES.govReduction,
        TAX_ARTICLES.govDestination,
      ];
  const basis: LegalBasis = {
    legislation: LC_CONSOLIDATED,
    articles: [...rateArticles, TAX_ARTICLES.declaration],
    technicalNote: `NT 2025.002 v1.62, ${reference ? `regra ${reference.rule}` : "regras UB18-10, UB18-20, UB37-10, UB37-20, UB56-10 e UB56-20"}`,
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
  const usesRateTable = !reference || (reference.tax === "CBS" && reference.article !== null);
  return applyTableReference(basis, usesRateTable ? { officialTable: "pCBS" } : {});
}

/** Regra de outra nota técnica que fundamenta o achado, no lugar da NT 2025.002. */
export interface TotalRuleReference {
  readonly rule: string;
  readonly note?: string;
}

const SIMPLES_TOTAL_RULES = "NT 2026.005 v1.01, regras W59h-10, W59h-20, W59i-10 e W59j-10";

/** Fundamentação da CR006. Sem referência (catálogo de regras), cita as duas notas técnicas. */
export function buildCr006LegalBasis(reference?: TotalRuleReference): LegalBasis {
  const totals = "NT 2025.002 v1.62 — Totalização em total/IBSCBSTot";
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, §§ 1º, 3º e 6º",
      "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote:
      reference === undefined
        ? `${totals}; ${SIMPLES_TOTAL_RULES}`
        : reference.note !== undefined
          ? `${reference.note}, regra ${reference.rule}`
          : totals,
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
}
