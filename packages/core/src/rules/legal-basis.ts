import { getManifest } from "@audita-reforma/dados";
import type { OfficialTableName } from "@audita-reforma/dados";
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

export function buildCr001LegalBasis(): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, caput, §§ 2º, 3º e 6º",
      "LC 214/2025, art. 341-G, IV e XIII (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.61 — Grupo UB (det/imposto/IBSCBS)",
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

export function buildCr004LegalBasis(): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 12 (base de cálculo)",
      "LC 214/2025, art. 14, I (alíquota da CBS)",
      "LC 214/2025, art. 16, parágrafo único (redação dada pela LC 227/2026, art. 174)",
      "LC 214/2025, art. 47, § 2º, I (crédito condicionado ao destaque correto)",
      "LC 214/2025, art. 60, § 1º (caráter declaratório e confissão do valor consignado)",
      "LC 214/2025, art. 341-F, I (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.61 — Cálculo de gCBS (pAliqEfet e vCBS)",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
}

export function buildCr005LegalBasis(): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 12 (base de cálculo)",
      "LC 214/2025, art. 14, II a IV, e art. 15 (alíquota do IBS: UF + Município ou DF)",
      "LC 214/2025, art. 16, parágrafo único (redação dada pela LC 227/2026, art. 174)",
      "LC 214/2025, art. 47, § 2º, I (crédito condicionado ao destaque correto)",
      "LC 214/2025, art. 60, § 1º (caráter declaratório e confissão do valor consignado)",
      "LC 214/2025, art. 341-F, I (incluído pela LC 227/2026, art. 174)",
    ],
    technicalNote: "NT 2025.002 v1.61 — Cálculo de gIBSUF, gIBSMun e vIBS",
    schemaProvenance: NFE_SCHEMA_PROVENANCE,
  };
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
