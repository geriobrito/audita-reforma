import { getManifest } from "@audita-reforma/dados";
import type { IsoDate, OfficialTableName } from "@audita-reforma/dados";
import type { LegalBasis, OfficialTableProvenance, SchemaProvenance } from "../types.js";

/**
 * Proveniência do esquema XML oficial da NF-e consultado para o parser e as regras do núcleo.
 */
export const NFE_SCHEMA_PROVENANCE: SchemaProvenance = {
  packageVersion: "PL_010i v1.03 (NT 2025.002 v1.60 / NT 2026.011 v1.00)",
  publishedAt: "2026-12-21",
  sourceUrl: "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=2ZYbFrRFKL8=",
  sha256: "dcc86a2234395c6bb8ef8d45ca78adadc41bc384893c96dbf6100bafa134ce61",
};

const LC_CONSOLIDATED =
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

/**
 * Fundamentação da CR001. O art. 348, §§ 3º e 4º, só alcança fatos geradores de 2026: com a data
 * de emissão informada, é citado apenas nesse ano; sem data (catálogo de regras), é citado sempre.
 */
export function buildCr001LegalBasis(
  issuedAt?: IsoDate,
  reference: RuleTableReference = {},
): LegalBasis {
  const articles = [
    "LC 214/2025, art. 60, caput, §§ 2º, 3º e 6º",
    "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
    "Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, I e §§ 1º a 4º (§ 1º com redação do Ato Conjunto RFB/CGIBS nº 7/2026)",
  ];
  if (issuedAt === undefined || issuedAt.startsWith("2026-")) {
    articles.push(
      "LC 214/2025, art. 348, §§ 3º e 4º (fatos geradores de 2026: em caso de auto de infração, intimação para suprir a omissão em 60 dias; atendê-la extingue a penalidade)",
    );
  }
  const basis: LegalBasis = {
    legislation: LC_CONSOLIDATED,
    articles,
    technicalNote:
      "NT 2025.002 v1.61 — Grupo UB (det/imposto/IBSCBS), regras de presença dos grupos (UB12, UB13, UB68, UB82a, UB112, UB116 e UB131); NT 2026.005 v1.01",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
  return applyTableReference(basis, reference);
}

export function buildCr002LegalBasis(): LegalBasis {
  const officialTable = getOfficialTableProvenance("cst");
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, caput, §§ 3º e 6º",
      "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.61 e IT 2025.002 v1.71 — Tabela CST IBS/CBS",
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
    technicalNote: "NT 2025.002 v1.61 e IT 2025.002 v1.71 — Tabela cClassTrib IBS/CBS",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
    ...(officialTable ? { officialTable } : {}),
  };
}

/** Tabela oficial e artigo específico que fundamentam um achado, além da base geral da regra. */
export interface RuleTableReference {
  readonly officialTable?: OfficialTableName;
  readonly specificArticle?: string | null;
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

export function buildCr004LegalBasis(reference: RuleTableReference = {}): LegalBasis {
  const basis: LegalBasis = {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 12 (base de cálculo)",
      "LC 214/2025, art. 14, I (alíquota da CBS)",
      "LC 214/2025, art. 16, parágrafo único (redação dada pela LC 227/2026, art. 174)",
      "LC 214/2025, art. 47, § 2º, I (crédito condicionado ao destaque correto)",
      "LC 214/2025, art. 60, § 1º (caráter declaratório e confissão do valor consignado)",
      "LC 214/2025, art. 341-F, I (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.61 — Cálculo de gCBS (gRed, gDif, gDevTrib e vCBS)",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
  return applyTableReference(basis, reference);
}

export function buildCr005LegalBasis(reference: RuleTableReference = {}): LegalBasis {
  const basis: LegalBasis = {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 12 (base de cálculo)",
      "LC 214/2025, art. 14, II a IV, e art. 15 (alíquota do IBS: UF + Município ou DF)",
      "LC 214/2025, art. 16, parágrafo único (redação dada pela LC 227/2026, art. 174)",
      "LC 214/2025, art. 47, § 2º, I (crédito condicionado ao destaque correto)",
      "LC 214/2025, art. 60, § 1º (caráter declaratório e confissão do valor consignado)",
      "LC 214/2025, art. 341-F, I (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.61 — Cálculo de gIBSUF, gIBSMun (gRed, gDif, gDevTrib e valores) e vIBS",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
  return applyTableReference(basis, reference);
}

export function buildCr006LegalBasis(): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, §§ 1º, 3º e 6º",
      "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.61 — Totalização em total/IBSCBSTot",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
}
