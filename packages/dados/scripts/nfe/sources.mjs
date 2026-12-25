import { isInsideLocations } from "../robot/locations.mjs";
import { OFFICIAL_LISTING_URL } from "../sources.mjs";

export const PORTAL_URL = "https://www.nfe.fazenda.gov.br/portal/";
const REFORM_PATH =
  "/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/";

/** Só estes endereços podem ser abertos pelo robô da NF-e. */
const ALLOWED_LOCATIONS = [
  { host: "www.nfe.fazenda.gov.br", path: "/portal/" },
  { host: "www.gov.br", path: REFORM_PATH },
];

/** O Portal só entrega a página a quem já aceitou o cookie de detecção. */
export const PORTAL_HEADERS = { Cookie: "AspxAutoDetectCookieSupport=1" };

const toListUrl = (contentType) => `${PORTAL_URL}listaConteudo.aspx?tipoConteudo=${contentType}`;

/**
 * Páginas que listam arquivos. `currentSection` é a seção do que está em vigor, ou null quando a
 * página não tem seções. `allRelated` marca a página em que tudo trata da reforma.
 */
export const LIST_PAGES = [
  {
    id: "tabelas",
    title: "Documentos > Diversos",
    url: OFFICIAL_LISTING_URL,
    currentSection: "Vigentes",
    allRelated: false,
  },
  {
    id: "notas-tecnicas",
    title: "Notas Técnicas",
    url: toListUrl("04BIflQt1aY="),
    currentSection: "Documentos vigentes",
    allRelated: false,
  },
  {
    id: "informes-tecnicos",
    title: "Informes Técnicos",
    url: toListUrl("hXzemuyNHW4="),
    currentSection: "Documentos vigentes",
    allRelated: false,
  },
  {
    id: "atos-conjuntos",
    title: "Atos RFB/CGIBS",
    url: toListUrl("ECxaPvwFHQE="),
    currentSection: null,
    allRelated: true,
  },
  {
    id: "atos-tecnicos",
    title: "Atos Técnicos Conjuntos",
    url: toListUrl("hXHrw4cadF8="),
    currentSection: null,
    allRelated: true,
  },
];

export const TABLES_PAGE_ID = "tabelas";

/** Os 20 avisos mais recentes: a página comum traz só 5, e poderia faltar algum entre execuções. */
export const NOTICES_PAGE = {
  id: "avisos",
  title: "Avisos do Portal da NF-e",
  url: `${PORTAL_URL}informe.aspx?ehCTG=false&page=0&pagesize=20`,
};

export const SCHEDULE_PAGE = {
  id: "cronograma",
  title: "Cronograma dos documentos fiscais eletrônicos (Receita Federal)",
  url: `https://www.gov.br${REFORM_PATH}orientacoes-da-reforma-tributaria/cronograma`,
};

export function isAllowedUrl(url) {
  return isInsideLocations(url, ALLOWED_LOCATIONS);
}

export function toFileUrl(id) {
  return `${PORTAL_URL}exibirArquivo.aspx?conteudo=${id}`;
}
