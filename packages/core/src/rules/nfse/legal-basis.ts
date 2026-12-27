import { NBS_LIST_ENTRIES } from "@audita-reforma/dados";
import type { NbsListEntry } from "@audita-reforma/dados";
import type { LegalBasis, ParsedNfse, SchemaProvenance } from "../../types.js";
import {
  LC_CONSOLIDATED,
  buildCr002LegalBasis,
  buildCr003LegalBasis,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
  buildCr007LegalBasis,
} from "../legal-basis.js";
import type { TaxLegalReference } from "../legal-basis.js";
import { PERIODS } from "../registry/periods.js";
import { SOURCES } from "../registry/sources.js";

export type NfseLayout = NonNullable<ParsedNfse["layout"]>;

/** Esquemas oficiais da NFS-e nacional, com o hash registrado em docs/fontes-nfse.md. */
export const NFSE_SCHEMA_PROVENANCE: Readonly<Record<NfseLayout, SchemaProvenance>> = {
  "1.01": {
    packageVersion: "Esquemas XSD da NFS-e nacional v1.01",
    publishedAt: "2026-02-09",
    sourceUrl: SOURCES.nfseSchema101.url,
    sha256: SOURCES.nfseSchema101.sha256,
  },
  "1.02": {
    packageVersion: "Esquemas XSD da NFS-e nacional v1.02",
    publishedAt: "2026-12-08",
    sourceUrl: SOURCES.nfseSchema102.url,
    sha256: SOURCES.nfseSchema102.sha256,
  },
};

/** Leiaute citado no catálogo de regras, sem uma nota específica. */
const CATALOG_LAYOUT: NfseLayout = "1.02";

function describeAnnex(layout: NfseLayout, rules: string): string {
  return `Anexo I da NFS-e (leiaute ${layout}), ${rules}`;
}

function adaptToNfse(basis: LegalBasis, layout: NfseLayout, rules: string): LegalBasis {
  return {
    ...basis,
    technicalNote: describeAnnex(layout, rules),
    schemaProvenance: NFSE_SCHEMA_PROVENANCE[layout],
  };
}

const COMPETENCE_ARTICLE =
  "Ato Conjunto RFB/CGIBS nº 12/2026, art. 27, § 1º (data de competência da NFS-e)";

/** Falta do destaque. A regra E0855 só existe no leiaute 1.02. */
export function buildCr101LegalBasis(
  layout: NfseLayout = CATALOG_LAYOUT,
  { citesListedCases = false }: { readonly citesListedCases?: boolean } = {},
): LegalBasis {
  const notices =
    "Comunicado do CGNFS-e de 07/08/2026 e Comunicado do CGNFS-e de 29/10/2026 (a falta do grupo não gera rejeição em 2026)";
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, caput, §§ 2º, 3º e 6º",
      'Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, III, "d" (serviços da lista da LC 116/2003: 01/10/2026; demais alíneas com redação do Ato Conjunto RFB/CGIBS nº 7/2026 ou do Ato Conjunto RFB/CGIBS nº 27/2026)',
      ...(citesListedCases
        ? [
            "Ato Conjunto RFB/CGIBS nº 12/2026, art. 26, I e II, e art. 208 (serviços dos regimes da DeRE em que a NFS-e é obrigatória, desde 14/12/2026)",
          ]
        : []),
      COMPETENCE_ARTICLE,
      "LC 214/2025, art. 348, §§ 3º e 4º (fatos geradores de 2026: em caso de auto de infração, intimação para suprir a omissão em 60 dias; atendê-la extingue a penalidade)",
    ],
    technicalNote:
      layout === "1.02" ? `${notices}; ${describeAnnex(layout, "regra E0855")}` : notices,
    schemaProvenance: NFSE_SCHEMA_PROVENANCE[layout],
  };
}

export function buildCr102LegalBasis(layout: NfseLayout = CATALOG_LAYOUT): LegalBasis {
  return {
    ...buildCr002LegalBasis(),
    technicalNote: "IT 2025.002 v1.80 — Tabela CST IBS/CBS",
    schemaProvenance: NFSE_SCHEMA_PROVENANCE[layout],
  };
}

export function buildCr103LegalBasis(
  layout: NfseLayout = CATALOG_LAYOUT,
  specificArticle?: string | null,
): LegalBasis {
  return {
    ...buildCr003LegalBasis(specificArticle),
    technicalNote: `IT 2025.002 v1.80 — Tabela cClassTrib IBS/CBS; ${describeAnnex(layout, "regras E0958 e E0959")}`,
    schemaProvenance: NFSE_SCHEMA_PROVENANCE[layout],
  };
}

export interface NfseTaxReference {
  readonly layout: NfseLayout;
  /** Regra do Anexo I que confere o campo. */
  readonly rule: string;
  readonly legal: TaxLegalReference;
}

export function buildCr104LegalBasis(reference?: NfseTaxReference): LegalBasis {
  return reference === undefined
    ? adaptToNfse(
        buildCr004LegalBasis({
          issuedAt: PERIODS.testYear.end,
          nominalRateArticle: "art. 346",
          hasReduction: true,
          differenceCents: -1,
        }),
        CATALOG_LAYOUT,
        "regras E1550, E1551, E1553, E1554 e E1582",
      )
    : adaptToNfse(
        buildCr004LegalBasis(reference.legal),
        reference.layout,
        `regra ${reference.rule}`,
      );
}

export function buildCr105LegalBasis(reference?: NfseTaxReference): LegalBasis {
  return reference === undefined
    ? adaptToNfse(
        buildCr005LegalBasis({
          issuedAt: PERIODS.testYear.end,
          nominalRateArticle: "art. 343",
          hasReduction: true,
          differenceCents: -1,
        }),
        CATALOG_LAYOUT,
        "regras E1540, E1541, E1545, E1546, E1548, E1549, E1557, E1568, E1572 e E1577",
      )
    : adaptToNfse(
        buildCr005LegalBasis(reference.legal),
        reference.layout,
        `regra ${reference.rule}`,
      );
}

export function buildCr106LegalBasis(
  layout: NfseLayout = CATALOG_LAYOUT,
  rules = "regras E1555 e E1556",
): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 60, §§ 1º, 3º e 6º",
      "LC 214/2025, art. 62 (padrão nacional da NFS-e)",
    ],
    technicalNote: describeAnnex(layout, rules),
    schemaProvenance: NFSE_SCHEMA_PROVENANCE[layout],
  };
}

export interface NfseRateReference {
  readonly layout: NfseLayout;
  readonly tax: "IBS" | "CBS";
  readonly article: string;
  readonly rule: string;
}

export function buildCr107LegalBasis(reference?: NfseRateReference): LegalBasis {
  if (reference !== undefined) {
    const { layout, tax, article, rule } = reference;
    return adaptToNfse(buildCr007LegalBasis({ tax, article, rule }), layout, `regra ${rule}`);
  }
  const ibs = buildCr007LegalBasis({
    tax: "IBS",
    article: "art. 343",
    rule: "",
  });
  const cbs = buildCr007LegalBasis({
    tax: "CBS",
    article: "art. 346",
    rule: "",
  });
  return adaptToNfse(
    { ...cbs, articles: [...new Set([...ibs.articles, ...cbs.articles])] },
    CATALOG_LAYOUT,
    "regras E1539, E1558 e E1578",
  );
}

/** Artigo que define a base e o que fica fora dela. */
export function buildCr108LegalBasis(layout: NfseLayout = CATALOG_LAYOUT): LegalBasis {
  return {
    legislation: LC_CONSOLIDATED,
    articles: [
      "LC 214/2025, art. 12, § 2º (não integram a base, entre outros: IBS, CBS, descontos incondicionais, reembolsos documentados e, de 2026 a 2032, ISS, PIS e COFINS)",
      COMPETENCE_ARTICLE,
    ],
    technicalNote: describeAnnex(layout, "regra E1530"),
    schemaProvenance: NFSE_SCHEMA_PROVENANCE[layout],
  };
}

/** Artigo e anexo que ligam a lista de NBS ao cClassTrib. */
export function listNbsArticles({ article, annex }: NbsListEntry): readonly string[] {
  return [`LC 214/2025, ${article}`, ...(annex !== null ? [`LC 214/2025, Anexo ${annex}`] : [])];
}

/** Listas fechadas de NBS. Sem uma lista, traz as de todas, para o catálogo de regras. */
export function buildCr109LegalBasis(
  layout: NfseLayout = CATALOG_LAYOUT,
  list?: NbsListEntry,
): LegalBasis {
  const lists =
    list !== undefined ? [list] : NBS_LIST_ENTRIES.filter(({ coverage }) => coverage === "closed");
  return {
    ...buildCr003LegalBasis(),
    articles: lists.flatMap(listNbsArticles),
    technicalNote: "IT 2025.002 v1.80 — Tabela cClassTrib IBS/CBS",
    schemaProvenance: NFSE_SCHEMA_PROVENANCE[layout],
  };
}
