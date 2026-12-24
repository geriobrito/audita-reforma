/**
 * Catálogo fixo das fontes oficiais primárias (Portal Nacional da NF-e).
 * Para atualizar a versão importada, atualize apenas este arquivo e execute
 * `npm run sync:dados`.
 */
export const OFFICIAL_WORKBOOKS = [
  {
    key: "classTribWorkbook",
    source: "Portal Nacional da NF-e — Informe Técnico 2025.002",
    sourceUrl:
      "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=twJ9haV4jgE=",
    documentVersion: "IT 2025.002 v1.80",
    publishedAt: "2026-12-23",
    filename: "IT 2025.002 v.1.80 - cClassTrib.xlsx",
    tables: {
      cst: {
        id: "nfe-it-2025-002-v1.80-cst",
        sheetName: "CST 2026-09-01",
      },
      cClassTrib: {
        id: "nfe-it-2025-002-v1.80-cclasstrib",
        sheetName: "cClass 2026-12-01",
      },
    },
  },
  {
    key: "credPresWorkbook",
    source: "Portal Nacional da NF-e — Informe Técnico 2025.002",
    sourceUrl:
      "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=2fJ9V18v0U8=",
    documentVersion: "IT 2025.002 v1.70",
    publishedAt: "2026-10-01",
    filename: "IT 2025.002 v.1.70 - cCredPres.xlsx",
    tables: {
      cCredPres: {
        id: "nfe-it-2025-002-v1.70-ccredpres",
        sheetName: "cCredPres",
      },
    },
  },
  {
    key: "cbsRateWorkbook",
    source: "Portal Nacional da NF-e — Informe Técnico 2026.002",
    sourceUrl:
      "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=bCVPiKuPsfA=",
    documentVersion: "IT 2026.002 v2.00",
    publishedAt: "2026-12-24",
    filename: "IT 2026.002 v.2.00 - Aliquotas da CBS.xlsx",
    tables: {
      pCBS: {
        id: "nfe-it-2026-002-v2.00-pcbs",
        sheetName: "Planilha1",
      },
    },
  },
  {
    key: "govReductionWorkbook",
    source: "Portal Nacional da NF-e — Informe Técnico 2026.005",
    sourceUrl:
      "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=mrOJwZZAufQ=",
    documentVersion: "IT 2026.005 v1.00",
    publishedAt: "2026-12-24",
    filename: "IT 2026.005 v.1.00 - Redutor de Compras Governamentais para CBS.xlsx",
    tables: {
      pRedutor: {
        id: "nfe-it-2026-005-v1.00-predutor",
        sheetName: "Planilha1",
      },
    },
  },
];

export const ALLOWED_SOURCE_ORIGIN = "https://www.nfe.fazenda.gov.br/";

/** Página Documentos > Diversos, em que o Portal lista as tabelas vigentes e as expiradas. */
export const OFFICIAL_LISTING_URL =
  "https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=/NJarYc9nus=";
