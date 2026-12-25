import type { IsoDate, LegalExcerptEntry, NbsListEntry, NbsListItem } from "./types.js";
import { isValidAtDate } from "./validity.js";

/**
 * Listas de NBS da LC 214/2025, transcritas da redação consolidada no Planalto, com a grafia da lei. O
 * item 29 do Anexo III, por exemplo, traz "1.2301.99.0", com um dígito a menos.
 *
 * Só entram os serviços. Ficam fora as mercadorias (NCM) dos Anexos IX, X e XI, que não vão na NFS-e, e
 * os itens vetados do Anexo XI.
 */

const LC_214 = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm";
/** Assinatura da lei; a página consolidada já inclui a LC 227/2026. */
const PUBLISHED_AT = "2025-01-16";
const COLLECTED_AT = "2026-12-25";
/** Vigência dos cClassTrib destas listas na tabela oficial (IT 2025.002). */
const VALIDITY = { start: "2026-01-01", end: null } as const;

/** Trechos da lei de onde saíram as listas, com o hash de cada um. */
export const LEGAL_EXCERPTS: readonly LegalExcerptEntry[] = [
  {
    id: "lc-214-2025-anexo-2",
    title: "LC 214/2025, Anexo II",
    sourceUrl: `${LC_214}#anexo2`,
    publishedAt: PUBLISHED_AT,
    collectedAt: COLLECTED_AT,
    excerptSha256: "3cb200456a5620c8d7092d4e1c34f67553405a0b634040f0ce0daf7d7cbb8e1f",
    datasetSha256: "33794d214ee2cbe85d67672d717b6096e2423c22cf1636dce3554d8170f18440",
    recordCount: 9,
  },
  {
    id: "lc-214-2025-anexo-3",
    title: "LC 214/2025, Anexo III",
    sourceUrl: `${LC_214}#anexo3`,
    publishedAt: PUBLISHED_AT,
    collectedAt: COLLECTED_AT,
    excerptSha256: "a52c8edd1dcab27507e1298cb8bbf948ff7e6eaf4c0dc5a4671acde6c6fd97f2",
    datasetSha256: "66db6dc760e128ad7094af73de862cdb8831acc73bd699ab761260864315c270",
    recordCount: 30,
  },
  {
    id: "lc-214-2025-anexo-9",
    title: "LC 214/2025, Anexo IX",
    sourceUrl: `${LC_214}#anexo9`,
    publishedAt: PUBLISHED_AT,
    collectedAt: COLLECTED_AT,
    excerptSha256: "4374334b122de90a66bbcc298f0094a78d7b9890f9ecac7c3933fa76021ffa23",
    datasetSha256: "be3893e6fb276b7649741f3fc8f0edad2a7b9cf18603939850b44b5283d48acb",
    recordCount: 13,
  },
  {
    id: "lc-214-2025-anexo-10",
    title: "LC 214/2025, Anexo X",
    sourceUrl: `${LC_214}#anexo10`,
    publishedAt: PUBLISHED_AT,
    collectedAt: COLLECTED_AT,
    excerptSha256: "715dcc021f7f0694f3cef81526a0151acfa5eed648074e07c0444f02553f538a",
    datasetSha256: "7446e4d878339631a492b6e448b31810690b54348ecc5903c9dc8db554ff13b3",
    recordCount: 53,
  },
  {
    id: "lc-214-2025-art-141-i",
    title: "LC 214/2025, art. 141, I",
    sourceUrl: `${LC_214}#art141`,
    publishedAt: PUBLISHED_AT,
    collectedAt: COLLECTED_AT,
    excerptSha256: "f23e45f6aea4a6421ff2209957e1fa4f29c7b7e82f7257d551b0e72795bb0734",
    datasetSha256: "da38211cecb81d4f1778d41859410cf062208c09b381f0b135bb6f663aa7b15d",
    recordCount: 1,
  },
  {
    id: "lc-214-2025-anexo-11",
    title: "LC 214/2025, Anexo XI",
    sourceUrl: `${LC_214}#anexo11`,
    publishedAt: PUBLISHED_AT,
    collectedAt: COLLECTED_AT,
    excerptSha256: "8989ab5bca2a5614c7a77db7a7bef122fa4c65a9b4353a4698f753a96445d052",
    datasetSha256: "69743d22ad580497d38c01bc6ad029305609490ec84c473cd94b5797625514b9",
    recordCount: 10,
  },
];

/** Um serviço da lista; sem código, a lei não diz a NBS dele. */
const service = (item: string, description: string, ...nbs: readonly string[]): NbsListItem => ({
  item,
  description,
  nbs,
});

export const NBS_LIST_ENTRIES: readonly NbsListEntry[] = [
  {
    sourceId: "lc-214-2025-anexo-2",
    classTribs: ["200028"],
    article: "art. 129",
    annex: "II",
    coverage: "partial",
    validity: VALIDITY,
    items: [
      service("1", "Ensino Infantil, inclusive creche e pré-escola", "1.2201.1"),
      service("2", "Ensino Fundamental", "1.2201.20.00"),
      service("3", "Ensino Médio", "1.2201.30.00"),
      service("4", "Ensino Técnico de Nível Médio", "1.2202.00.00"),
      service(
        "5",
        "Ensino para jovens e adultos destinado àqueles que não tiveram acesso ou continuidade de estudos no ensino fundamental e médio na idade própria",
        "1.2203",
      ),
      service(
        "6",
        "Ensino Superior, compreendidos os cursos e programas de graduação, pós-graduação, de extensão e cursos sequenciais",
        "1.2204",
      ),
      service(
        "7",
        "Ensino de sistemas linguísticos de natureza visomotora e de escrita tátil",
        "1.2205.13.00",
      ),
      service("8", "Ensino de línguas nativas de povos originários", "1.2205.13.00"),
      service(
        "9",
        "Educação especial destinada a pessoas com deficiência, transtornos globais do desenvolvimento e altas habilidades ou superdotação, de modo isolado ou agregado a qualquer das etapas de educação tratadas neste Anexo",
      ),
    ],
  },
  {
    sourceId: "lc-214-2025-anexo-3",
    classTribs: ["200029"],
    article: "art. 130",
    annex: "III",
    coverage: "closed",
    validity: VALIDITY,
    items: [
      service("1", "Serviços cirúrgicos", "1.2301.11.00"),
      service("2", "Serviços ginecológicos e obstétricos", "1.2301.12.00"),
      service("3", "Serviços psiquiátricos", "1.2301.13.00"),
      service("4", "Serviços prestados em Unidades de Terapia Intensiva", "1.2301.14.00"),
      service("5", "Serviços de atendimento de urgência", "1.2301.15.00"),
      service(
        "6",
        "Serviços hospitalares não classificados em subposições anteriores",
        "1.2301.19.00",
      ),
      service("7", "Serviços de clínica médica", "1.2301.21.00"),
      service("8", "Serviços médicos especializados", "1.2301.22.00"),
      service("9", "Serviços odontológicos", "1.2301.23.00"),
      service("10", "Serviços de enfermagem", "1.2301.91.00"),
      service("11", "Serviços de fisioterapia", "1.2301.92.00"),
      service("12", "Serviços laboratoriais", "1.2301.93.00"),
      service("13", "Serviços de diagnóstico por imagem", "1.2301.94.00"),
      service("14", "Serviços de bancos de material biológico humano", "1.2301.95.00"),
      service("15", "Serviços de ambulância", "1.2301.96.00"),
      service("16", "Serviços de assistência ao parto e pós-parto", "1.2301.97.00"),
      service("17", "Serviços de psicologia", "1.2301.98.00"),
      service("18", "Serviços de vigilância sanitária", "1.2301.99.00"),
      service("19", "Serviços de epidemiologia", "1.2301.99.00"),
      service("20", "Serviços de vacinação", "1.2301.99.00"),
      service("21", "Serviços de fonoaudiologia", "1.2301.99.00"),
      service("22", "Serviços de nutrição", "1.2301.99.00"),
      service("23", "Serviços de optometria", "1.2301.99.00"),
      service("24", "Serviços de instrumentação cirúrgica", "1.2301.99.00"),
      service("25", "Serviços de biomedicina", "1.2301.99.00"),
      service("26", "Serviços farmacêuticos", "1.2301.99.00"),
      service(
        "27",
        "Serviços de cuidado e assistência a idosos e pessoas com deficiência em unidades de acolhimento",
        "1.2302",
      ),
      service(
        "28",
        "Serviços domiciliares de apoio a pessoas adultas, idosas, crianças, adolescentes, pessoas com transtornos mentais e com deficiências",
        "1.2301.99.00",
      ),
      service("29", "Serviços de esterilização", "1.2301.99.0"),
      service("30", "Serviços funerários, de cremação e de embalsamamento", "1.2603.00.00"),
    ],
  },
  {
    sourceId: "lc-214-2025-anexo-9",
    classTribs: ["200038"],
    article: "art. 138",
    annex: "IX",
    coverage: "partial",
    validity: VALIDITY,
    items: [
      service("22", "Serviços agronômicos", "1.1410.90.00"),
      service(
        "23",
        "Serviços de técnico agrícola, agropecuário ou em agroecologia",
        "1.1410.90.00",
      ),
      service(
        "24",
        "Serviços veterinários para produção animal",
        "1.1405.21.00",
        "1.1405.22.00",
        "1.1405.90.00",
      ),
      service("25", "Serviços de zootecnistas", "1.1410.90.00"),
      service("26", "Serviços de inseminação e fertilização de animais de criação", "1.1405.22.00"),
      service("27", "Serviços de engenharia florestal", "1.1403.10.00"),
      service("28", "Serviços de pulverização e controle de pragas", "1.1901.10.00"),
      service(
        "29",
        "Serviços de semeadura, adubação, inclusive mistura de adubos, reparação de solo, plantio e colheita",
        "1.1901.10.00",
      ),
      service("30", "Serviços de projetos para irrigação e fertirrigação", "1.1403.29.00"),
      service(
        "31",
        "Serviços de análise laboratorial de solos, sementes e outros materiais propagativos, fitossanitários, água de produção, bromatologia e sanidade animal",
        "1.1404.41.00",
      ),
      service("32", "Licenciamento de direitos sobre cultivares", "1.1105.10.00"),
      service("33", "Cessão definitiva de direitos sobre cultivares", "1.1109.10.00"),
      service(
        "34",
        "Melhoramento genético de animais e plantas e biotecnologia, inclusive seus royalties",
      ),
    ],
  },
  {
    sourceId: "lc-214-2025-anexo-10",
    classTribs: ["200039"],
    article: "art. 139",
    annex: "X",
    coverage: "partial",
    validity: VALIDITY,
    items: [
      service("1", "Licenciamento de direitos de autor e de direitos conexos", "1.1103"),
      service("2", "Licenciamento de direitos de obras literárias", "1.1103.10.00"),
      service("3", "Licenciamento de direitos de autor de obras cinematográficas", "1.1103.31.00"),
      service("4", "Licenciamento de direitos de autor de obras jornalísticas", "1.1103.32.00"),
      service(
        "5",
        "Licenciamento de direitos conexos de artistas intérpretes ou executantes em obras audiovisuais",
        "1.1103.34.00",
      ),
      service(
        "6",
        "Licenciamento de direitos conexos de produtores de obras audiovisuais",
        "1.1103.35.00",
      ),
      service(
        "7",
        "Licenciamento de direitos de obras audiovisuais destinadas à televisão",
        "1.1103.36",
      ),
      service("8", "Licenciamento de direitos de obras musicais e fonogramas", "1.1103.4"),
      service("9", "Cessão temporária de direitos de obras literárias", "1.1106.10.00"),
      service(
        "10",
        "Cessão temporária de direitos de autor de obras cinematográficas",
        "1.1106.31.00",
      ),
      service(
        "11",
        "Cessão temporária de direitos de autor de obras jornalísticas",
        "1.1106.32.00",
      ),
      service(
        "12",
        "Cessão temporária de direitos conexos de artistas intérpretes ou executantes em obras audiovisuais",
        "1.1106.34.00",
      ),
      service(
        "13",
        "Cessão temporária de direitos conexos de produtores de obras audiovisuais",
        "1.1106.35.00",
      ),
      service(
        "14",
        "Cessão temporária de direitos de obras audiovisuais destinadas à televisão",
        "1.1106.36",
      ),
      service("15", "Cessão temporária de direitos de obras musicais e fonogramas", "1.1106.4"),
      service("16", "Cessão definitiva de direitos de obras literárias", "1.1107.10.00"),
      service("17", "Cessão definitiva de direitos de obras cinematográficas", "1.1107.31.00"),
      service("18", "Cessão definitiva de direitos de obras jornalísticas", "1.1107.32.00"),
      service("19", "Cessão definitiva de direitos de obras musicais e fonogramas", "1.1107.40.00"),
      service("20", "Serviços de agências de notícias para jornais e periódicos", "1.1704.10.00"),
      service("21", "Serviços de agências de notícias para mídia audiovisual", "1.1704.20.00"),
      service(
        "22",
        "Serviços de assistência e organização de convenções, feiras de negócios, exposições e outros eventos",
        "1.1806.6",
      ),
      service(
        "23",
        "Serviços de gravação de som em estúdio destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.11.00",
      ),
      service(
        "24",
        "Serviços de gravação de som ao vivo destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.12.00",
      ),
      service(
        "25",
        "Serviços de produção de programas de televisão, videoteipes e filmes",
        "1.2501.21.00",
      ),
      service("26", "Serviços de produção de programas de rádio", "1.2501.22.00"),
      service(
        "27",
        "Serviços de edição de obras audiovisuais destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.31.00",
      ),
      service(
        "28",
        "Serviços de duplicação e transferência de obras audiovisuais destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.32.00",
      ),
      service(
        "29",
        "Serviços de correção de cor e restauração digital de obras audiovisuais destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.33.00",
      ),
      service(
        "30",
        "Serviços de efeitos visuais em obras audiovisuais destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.34.00",
      ),
      service(
        "31",
        "Serviços de animação destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.35.00",
      ),
      service(
        "32",
        "Serviços de legendas, títulos e dublagem em obras audiovisuais destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.36.00",
      ),
      service(
        "33",
        "Serviços de projeto e edição de som em obras audiovisuais destinados diretamente às produções nacionais artísticas, culturais e audiovisuais",
        "1.2501.37.00",
      ),
      service("34", "Serviços de projeção de filmes", "1.2501.50.00"),
      service(
        "35",
        "Serviços de produção audiovisual, de apoio e relacionados não classificados em subposições anteriores",
        "1.2501.90.00",
      ),
      service(
        "36",
        "Serviços de organização e promoção de atuações artísticas ao vivo",
        "1.2502.10.00",
      ),
      service(
        "37",
        "Serviços de produção e apresentação de atuações artísticas ao vivo, inclusive os ingressos relativos a estes serviços",
        "1.2502.20.00",
      ),
      service("38", "Serviços de atuação artística", "1.2503.10.00"),
      service(
        "39",
        "Serviços de autores, compositores, escultores, pintores e outros artistas, exceto os de atuação artística",
        "1.2503.20.00",
      ),
      service(
        "40",
        "Serviços de museus, inclusive serviços relativos a mostras e coleções de arte",
        "1.2504.11.00",
      ),
      service(
        "41",
        "Serviços de reservas de ingressos para eventos de produções nacionais artísticas, culturais e audiovisuais",
        "1.1805.32.00",
      ),
      service(
        "46",
        "Licenciamento de direitos conexos de artistas intérpretes ou executantes",
        "1.1103.42.00",
      ),
      service("47", "Cessão temporária de direitos de autor e de direitos conexos", "1.1106"),
      service(
        "48",
        "Cessão temporária de direitos conexos de artistas intérpretes ou executantes",
        "1.1106.42.00",
      ),
      service("49", "Licenciamento de direitos de autor de obras teatrais"),
      service("50", "Licenciamento de direitos conexos de produtores de obras teatrais"),
      service(
        "51",
        "Licenciamento de direitos conexos de artistas intérpretes ou executantes em obras teatrais",
      ),
      service("52", "Cessão temporária de direitos de autor de obras teatrais"),
      service(
        "53",
        "Cessão temporária de direitos conexos de artistas intérpretes ou executantes em obras teatrais",
      ),
      service(
        "54",
        "Cessão temporária de direitos conexos de produtores intérpretes ou executantes em obras teatrais",
      ),
      service(
        "55",
        "Serviços de sonorização, iluminação, figurino, videografia e cenografia para atuações artísticas ao vivo, destinados às produções de que trata o art. 139 desta Lei Complementar",
        "1.2502.30.00",
      ),
      service(
        "56",
        "Serviços de locação, montagem e desmontagem de palcos, destinados às produções de que trata o art. 139 desta Lei Complementar",
        "1.0105.70.00",
      ),
      service(
        "57",
        "Serviços de apresentação e promoção de atuações artísticas, inclusive gestão de espaços destinados a apresentações de exposições de artes cênicas, espetáculos e demais produções de que trata o art. 139 desta Lei Complementar",
        "1.2502.90.00",
      ),
    ],
  },
  {
    sourceId: "lc-214-2025-art-141-i",
    classTribs: ["200041"],
    article: "art. 141, I",
    annex: null,
    coverage: "closed",
    validity: VALIDITY,
    items: [service("I", "Fornecimento de serviço de educação desportiva", "1.2205.12.00")],
  },
  {
    sourceId: "lc-214-2025-anexo-11",
    classTribs: ["200043", "200044"],
    article: "art. 142",
    annex: "XI",
    coverage: "partial",
    validity: VALIDITY,
    items: [
      service("1.1", "Segurança em Tecnologia da Informação (TI)", "1.1501.20.00"),
      service(
        "1.2",
        "Serviços de projeto e desenvolvimento de aplicativos e programas em Tecnologia da Informação (TI) não classificados em subposições anteriores",
        "1.1502.90.00",
      ),
      service(
        "1.3",
        "Serviços de Tecnologia da Informação (TI) não classificados em subposições anteriores",
        "1.1510.00.00",
      ),
      service(
        "1.6",
        "Serviço de localização de dispositivo perdido ou furtado, para proteção de informações pessoais",
      ),
      service(
        "1.7",
        "Serviço de bloqueio de dispositivo perdido ou furtado, para proteção de informações pessoais",
      ),
      service(
        "1.10",
        "Serviço de monitoramento de uso de dados pessoais e corporativos em redes do tipo onion",
      ),
      service("1.11", "Serviço de conexão protegida e criptografada para dispositivos"),
      service(
        "1.12",
        "Identificação e alerta de arquivos maliciosos ou alterações indevidas em dispositivos, que permitam o acesso a informações",
      ),
      service(
        "1.13",
        "Serviços de manutenção e reparação de veículos militares para uso pela segurança nacional",
        "1.2001.35.00",
      ),
      service(
        "1.14",
        "Serviços de manutenção e reparação de equipamentos militares para uso pela segurança nacional",
        "1.2001.83.00",
      ),
    ],
  },
];

/** Lista de NBS que a lei liga ao cClassTrib na data; undefined quando não há. */
export function findNbsList(classTrib: string, isoDate: IsoDate): NbsListEntry | undefined {
  return NBS_LIST_ENTRIES.find(
    ({ classTribs, validity }) =>
      classTribs.includes(classTrib) && isValidAtDate(validity, isoDate),
  );
}

/**
 * A NBS, com os nove dígitos do XML, está na lista? Código da lei com menos dígitos, como 1.2302, vale
 * para todos os que começam por ele.
 */
export function isNbsInList({ items }: NbsListEntry, nbsDigits: string): boolean {
  return items.some(({ nbs }) =>
    nbs.some((code) => nbsDigits.startsWith(code.replaceAll(".", ""))),
  );
}
