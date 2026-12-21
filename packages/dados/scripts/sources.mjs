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
      "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=Lt6DZCZap0g=",
    documentVersion: "IT 2025.002 v1.71",
    publishedAt: "2026-10-30",
    filename: "Tabela IT 2025.002 v.1.71 - cClassTrib.xlsx",
    tables: {
      cst: {
        id: "nfe-it-2025-002-v1.71-cst",
        sheetName: "CST 2026-09-01",
      },
      cClassTrib: {
        id: "nfe-it-2025-002-v1.71-cclasstrib",
        sheetName: "cClass 2026-09-01",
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
];

export const ALLOWED_SOURCE_ORIGIN = "https://www.nfe.fazenda.gov.br/";
