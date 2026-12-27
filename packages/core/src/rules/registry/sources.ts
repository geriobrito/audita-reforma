import type { OfficialSource } from "./types.js";

/**
 * Fontes oficiais usadas pelas regras, cada uma uma vez. Os links do relatório saem daqui, por
 * legal-sources.ts. Os endereços foram abertos em 24/12/2026, salvo indicação em `consultedAt`.
 */

const PLANALTO = "https://www.planalto.gov.br/ccivil_03/leis/lcp";
const DECREES_2026 = "https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto";
const CGIBS_FILES = "https://www.cgibs.gov.br/upload/arquivos";
const NFSE_PORTAL = "https://www.gov.br/nfse/pt-br";
const NFSE_LIBRARY = `${NFSE_PORTAL}/biblioteca/documentacao-tecnica`;
/** O Portal da NF-e dá um endereço a cada versão do documento. */
const portalFile = (id: string): string =>
  `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=${id}`;

const CONSULTED_AT = "2026-12-24";

export const SOURCES = {
  lc214: {
    title: "LC 214/2025",
    kind: "law",
    version: "consolidada, com a LC 227/2026",
    url: `${PLANALTO}/lcp214.htm`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  /** O art. 174 reúne as mudanças na LC 214/2025. */
  lc227: {
    title: "LC 227/2026",
    kind: "law",
    version: null,
    url: `${PLANALTO}/lcp227.htm#art174`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  lc116: {
    title: "LC 116/2003",
    kind: "law",
    version: null,
    url: `${PLANALTO}/lcp116.htm`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  /** A redação de 2027 está nos arts. 517 e 519 da LC 214/2025; a página ainda traz a anterior. */
  lc123: {
    title: "LC 123/2006",
    kind: "law",
    version: null,
    url: `${PLANALTO}/lcp123.htm`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  /**
   * A redação de 2027 vem das Resoluções CGSN nº 190 (art. 106, § 1º, V) e nº 196 (arts. 59, § 4º, e
   * 59-A). A página a mostra como modificação prevista para 01/01/2027.
   */
  cgsn140: {
    title: "Resolução CGSN nº 140/2018",
    kind: "resolution",
    version: "com as Resoluções CGSN nº 190 e nº 196, de 2026",
    url: "https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/92278",
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  /** Regulamento da CBS. O Decreto nº 13.075/2026 incluiu o art. 115, § 3º. */
  decree12955: {
    title: "Decreto nº 12.955/2026",
    kind: "decree",
    version: "com o Decreto nº 13.075/2026",
    url: `${DECREES_2026}/d12955.htm`,
    sha256: null,
    consultedAt: "2026-12-27",
  },
  decree13140: {
    title: "Decreto nº 13.140/2026",
    kind: "decree",
    version: null,
    url: `${DECREES_2026}/d13140.htm`,
    sha256: null,
    consultedAt: "2026-12-27",
  },
  /** Regulamento do IBS, no texto original. O art. 617, IV, vem da Resolução CGIBS nº 13/2026. */
  cgibs6: {
    title: "Resolução CGIBS nº 6/2026",
    kind: "resolution",
    version: null,
    url: `${CGIBS_FILES}/202604/30084927-res-cgibs-n-6-30-abr-2026-regulamenta-o-ibs.pdf`,
    sha256: "9ed7032ef9c25bbee51bdb5e90f60e1ad01a2bf56cb41a28221c3db7f61d419a",
    consultedAt: "2026-12-27",
  },
  cgibs13: {
    title: "Resolução CGIBS nº 13/2026",
    kind: "resolution",
    version: null,
    url: `${CGIBS_FILES}/202607/22121010-resolucao-cgibs-n-13-de-22-de-julho-de-2026.pdf`,
    sha256: "527f5b01b2c8effd984c0334ab1c3068d3926f4f77f90d023211758ee67f7222",
    consultedAt: "2026-12-27",
  },
  jointAct4: {
    title: "Ato Conjunto RFB/CGIBS nº 4/2026",
    kind: "jointAct",
    version: "com os Atos Conjuntos RFB/CGIBS nº 7 e nº 27, de 2026",
    url: portalFile("esD6zF5PwcE="),
    sha256: "64ab779b13ad3df47530bf9a77a07cd42402ebd5b2cff5ede403b0169c0f7b99",
    consultedAt: CONSULTED_AT,
  },
  /**
   * O arquivo do CGIBS está assinado, mas traz "MINUTA" no cabeçalho. A publicação no DOU não foi
   * conferida.
   */
  jointAct6: {
    title: "Ato Conjunto RFB/CGIBS nº 6/2026",
    kind: "jointAct",
    version: null,
    url: `${CGIBS_FILES}/202608/28193542-ade-rfb-cgibs-n-6-28-8-2026-com-paragrafo-unico-assinado.pdf`,
    sha256: "ecb129d646f2b6170e5174d17dec0902f8901fc7afecd10b70bcb2e289ac652b",
    consultedAt: "2026-12-27",
  },
  jointAct7: {
    title: "Ato Conjunto RFB/CGIBS nº 7/2026",
    kind: "jointAct",
    version: null,
    url: portalFile("fbGtSAqS8Qo="),
    sha256: "df17be4eaff54cbfc1cc2c5f41a5987ae5f91d6da2525aa8ef0557acb97c2df1",
    consultedAt: CONSULTED_AT,
  },
  jointAct12: {
    title: "Ato Conjunto RFB/CGIBS nº 12/2026",
    kind: "jointAct",
    version: null,
    url: portalFile("twppWb2SCpo="),
    sha256: "76f8abbe6a8333fbdf1daa49a073c06f3aa2114180e0183c402adf188e97d137",
    consultedAt: CONSULTED_AT,
  },
  /**
   * Publicado no DOU de 23/12/2026 (edição 241-C, Seção 1 - Extra C, página 4), com o mesmo texto deste
   * arquivo do CGIBS.
   */
  jointAct27: {
    title: "Ato Conjunto RFB/CGIBS nº 27/2026",
    kind: "jointAct",
    version: null,
    url: "https://www.cgibs.gov.br/upload/arquivos/202612/23212123-ato-conjunto-rfb-cgibs-27pdf-261223-212048.pdf",
    sha256: "5f6c71e0ef0fc5740e5d5e34fc5feb6bdc30a0e47eb2ec138d6fc37e0aac38ea",
    consultedAt: "2026-12-25",
  },
  /**
   * Orientação, e não norma: não cria obrigação. É uma página, sem arquivo para baixar; o hash do texto
   * está em docs/fontes-simples.md.
   */
  jointNotice1223: {
    title: "Comunicado Conjunto RFB/CGIBS de 23/12/2026",
    kind: "officialNotice",
    version: null,
    url: "https://www.gov.br/fazenda/pt-br/canais_atendimento/imprensa/notas-conjuntas/comite-gestor-do-IBS-e-receita-federal-emitem-comunicado-conjunto-sobre-adiamento-da-reforma-tributaria",
    sha256: null,
    consultedAt: "2026-12-25",
  },
  /** Texto integral no Senado. O manifesto de packages/dados guarda o PDF do DOU, com o hash. */
  senate61: {
    title: "Resolução do Senado Federal nº 61, de 2026",
    kind: "resolution",
    version: null,
    url: "https://legis.senado.leg.br/norma/44612226/publicacao/44616287",
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  stfAgreement: {
    title: "Acordo nas ADIs 8.053 e 8.071, homologado em 21/12/2026",
    kind: "courtDecision",
    version: "sujeito a referendo do plenário",
    urlGap:
      "o portal do STF recusa o acesso automático (erro 403), e o endereço dos processos não pôde ser aberto e conferido; a leitura foi feita em cópias do acordo e da decisão",
    consultedAt: CONSULTED_AT,
  },
  nt2025002: {
    title: "NT 2025.002",
    kind: "technicalNote",
    version: "1.62",
    url: portalFile("jSbrC2dPO8M="),
    sha256: "31e2a73c09055732d8c7098539be674485badbe7d3d324670a52ff777b5fbc4e",
    consultedAt: CONSULTED_AT,
  },
  nt2026005: {
    title: "NT 2026.005",
    kind: "technicalNote",
    version: "1.01",
    url: portalFile("zSgnErINMF8="),
    sha256: "1fc8ba27a0aff4037aaad2a1a2af0f884f8b16d8f8ffc4d0be3b0468325ad897",
    consultedAt: CONSULTED_AT,
  },
  cstTable: {
    title: "Tabela de CST do IBS e da CBS",
    kind: "officialTable",
    version: "IT 2025.002 v1.80",
    manifestId: "nfe-it-2025-002-v1.80-cst",
    consultedAt: CONSULTED_AT,
  },
  classTribTable: {
    title: "Tabela de cClassTrib do IBS e da CBS",
    kind: "officialTable",
    version: "IT 2025.002 v1.80",
    manifestId: "nfe-it-2025-002-v1.80-cclasstrib",
    consultedAt: CONSULTED_AT,
  },
  credPresTable: {
    title: "Tabela de crédito presumido",
    kind: "officialTable",
    version: "IT 2025.002 v1.70",
    manifestId: "nfe-it-2025-002-v1.70-ccredpres",
    consultedAt: CONSULTED_AT,
  },
  cbsRateTable: {
    title: "Tabela de alíquotas da CBS",
    kind: "officialTable",
    version: "IT 2026.002 v2.00",
    manifestId: "nfe-it-2026-002-v2.00-pcbs",
    consultedAt: CONSULTED_AT,
  },
  nfeSchema: {
    title: "Esquema XML da NF-e",
    kind: "layout",
    version: "PL_010i v1.03",
    url: portalFile("2ZYbFrRFKL8="),
    sha256: "dcc86a2234395c6bb8ef8d45ca78adadc41bc384893c96dbf6100bafa134ce61",
    consultedAt: CONSULTED_AT,
  },
  nfseSchema101: {
    title: "Esquemas XSD da NFS-e nacional",
    kind: "layout",
    version: "1.01",
    url: `${NFSE_LIBRARY}/documentacao-atual/esquemas-xsd-v1.01-20260209.zip/@@download/file`,
    sha256: "e7935cbd9470527c6cc32984c1b2263e614183bf0139ce2733eaaed2de9a8072",
    consultedAt: CONSULTED_AT,
  },
  nfseSchema102: {
    title: "Esquemas XSD da NFS-e nacional",
    kind: "layout",
    version: "1.02",
    url: `${NFSE_LIBRARY}/documentacao-atual/esquemas-xsd-v1.02-20261208.zip/@@download/file`,
    sha256: "1674752917cda3f7d7ba318c4550e2dd9a1c5af93009680f24f42616db4529e3",
    consultedAt: CONSULTED_AT,
  },
  /** Página que lista os documentos: os arquivos da NFS-e mudam de nome a cada versão. */
  nfseAnnexI: {
    title: "Anexo I da NFS-e",
    kind: "layout",
    version: "leiautes 1.01 e 1.02",
    url: `${NFSE_LIBRARY}/documentacao-atual`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  /** Página que também lista as NT 007 e 009 da NFS-e. */
  nfseReformDocuments: {
    title: "Anexo VIII, NT 007 e NT 009 da NFS-e",
    kind: "layout",
    version: null,
    url: `${NFSE_LIBRARY}/rtc`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  nfseSchedule: {
    title: "Cronograma da NT 009 da NFS-e",
    kind: "officialNotice",
    version: null,
    url: `${NFSE_LIBRARY}/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  /** Os endereços dos comunicados são os do portal, sem correção. */
  nfseNotice0807: {
    title: "Comunicado do CGNFS-e de 07/08/2026",
    kind: "officialNotice",
    version: null,
    url: `${NFSE_PORTAL}/noticias/cgnfs-e-orienta-sobre-os-prazos-para%20destaque-de-ibs-cbs-nas-notas-fiscais-de-servico`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
  nfseNotice1029: {
    title: "Comunicado do CGNFS-e de 29/10/2026",
    kind: "officialNotice",
    version: null,
    url: `${NFSE_PORTAL}/noticias/nfs-e-nacional-confira-oas-rientacoes-sobre-leiaute-em-producao-regras-de-preenchimento-de-ibs-cbs-e-status-da-nota-tecnica-009`,
    sha256: null,
    consultedAt: CONSULTED_AT,
  },
} as const satisfies Record<string, OfficialSource>;

export type SourceId = keyof typeof SOURCES;
