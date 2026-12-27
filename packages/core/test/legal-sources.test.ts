import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getAllClassTribs, getManifest } from "@audita-reforma/dados";
import {
  OFFICIAL_SOURCE_HOSTS,
  auditXml,
  buildCr001LegalBasis,
  buildCr002LegalBasis,
  buildCr003LegalBasis,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
  buildCr006LegalBasis,
  buildCr007LegalBasis,
  buildCr101LegalBasis,
  buildCr102LegalBasis,
  buildCr103LegalBasis,
  buildCr104LegalBasis,
  buildCr105LegalBasis,
  buildCr106LegalBasis,
  buildCr107LegalBasis,
  buildCr108LegalBasis,
  buildCr109LegalBasis,
  formatLegalBasisSummary,
  splitLegalCitations,
} from "../src/index.js";

const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");
const LC_214 = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm";
const PORTAL = "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=";

/** Pares [texto do link, URL]. */
const linksOf = (text: string) =>
  splitLegalCitations(text).flatMap((part) => (part.link ? [[part.text, part.link.url]] : []));

/** Tudo o que o site mostra com citação: fundamentações, avisos e catálogo de regras. */
function collectTexts(): readonly string[] {
  const texts = new Set<string>();
  for (const name of fs.readdirSync(FIXTURES_DIR).filter((file) => /\.xml$/.test(file))) {
    const result = auditXml(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8"));
    result.findings.forEach((finding) => texts.add(formatLegalBasisSummary(finding.legalBasis)));
    result.notices.forEach((notice) => texts.add(notice.message));
  }
  const catalog = [
    buildCr001LegalBasis(undefined, { citesIndividualStart: true }),
    buildCr002LegalBasis(),
    buildCr004LegalBasis(),
    buildCr005LegalBasis(),
    buildCr006LegalBasis(),
    buildCr007LegalBasis(),
    buildCr101LegalBasis(),
    buildCr102LegalBasis(),
    buildCr103LegalBasis(),
    buildCr104LegalBasis(),
    buildCr105LegalBasis(),
    buildCr106LegalBasis(),
    buildCr107LegalBasis(),
    buildCr108LegalBasis(),
    buildCr109LegalBasis(),
    ...getAllClassTribs().map(({ legalBasis }) => buildCr003LegalBasis(legalBasis.lc214Article)),
  ];
  catalog.forEach((basis) => texts.add(formatLegalBasisSummary(basis)));
  return [...texts];
}

describe("links da base legal", () => {
  it("cada fonte aprovada aponta para o endereço conferido", () => {
    expect(linksOf("LC 214/2025, art. 60, § 1º")).toEqual([["LC 214/2025, art. 60", `${LC_214}#art60`]]);
    expect(linksOf("LC 214/2025, Art. 9º, II")).toEqual([["LC 214/2025, Art. 9º", `${LC_214}#art9`]]);
    expect(linksOf("LC 214/2025, art. 341-F, I e § 3º")).toEqual([
      ["LC 214/2025, art. 341-F", `${LC_214}#art341f`],
    ]);
    expect(linksOf("NT 2025.002 v1.62, regra UB18-10")).toEqual([
      ["NT 2025.002 v1.62", `${PORTAL}jSbrC2dPO8M=`],
    ]);
    expect(linksOf("(NT 2025.002, regra UB13-30)")).toEqual([["NT 2025.002", `${PORTAL}jSbrC2dPO8M=`]]);
    expect(linksOf("NT 2026.005 v1.01.")).toEqual([["NT 2026.005 v1.01", `${PORTAL}zSgnErINMF8=`]]);
    expect(linksOf("Tabela x (IT 2025.002 v1.80)")).toEqual([
      ["IT 2025.002 v1.80", `${PORTAL}twJ9haV4jgE=`],
    ]);
    expect(linksOf("IT 2025.002 v1.70, IT 2026.002 v2.00 e IT 2026.005 v1.00")).toEqual([
      ["IT 2025.002 v1.70", `${PORTAL}2fJ9V18v0U8=`],
      ["IT 2026.002 v2.00", `${PORTAL}bCVPiKuPsfA=`],
      ["IT 2026.005 v1.00", `${PORTAL}mrOJwZZAufQ=`],
    ]);
    expect(linksOf("Ato Conjunto RFB/CGIBS nº 4/2026 e Ato Conjunto nº 7/2026")).toEqual([
      ["Ato Conjunto RFB/CGIBS nº 4/2026", `${PORTAL}esD6zF5PwcE=`],
      ["Ato Conjunto nº 7/2026", `${PORTAL}fbGtSAqS8Qo=`],
    ]);
    expect(linksOf("Ato Conjunto RFB/CGIBS nº 12/2026, arts. 36 a 38")).toEqual([
      ["Ato Conjunto RFB/CGIBS nº 12/2026", `${PORTAL}twppWb2SCpo=`],
    ]);
    expect(linksOf("Ato Conjunto RFB/CGIBS nº 27/2026")).toEqual([
      [
        "Ato Conjunto RFB/CGIBS nº 27/2026",
        "https://www.cgibs.gov.br/upload/arquivos/202612/23212123-ato-conjunto-rfb-cgibs-27pdf-261223-212048.pdf",
      ],
    ]);
    const cgibs = "https://www.cgibs.gov.br/upload/arquivos";
    const decrees = "https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto";
    expect(linksOf("Ato Conjunto RFB/CGIBS nº 6/2026, arts. 2º e 3º")).toEqual([
      [
        "Ato Conjunto RFB/CGIBS nº 6/2026",
        `${cgibs}/202608/28193542-ade-rfb-cgibs-n-6-28-8-2026-com-paragrafo-unico-assinado.pdf`,
      ],
    ]);
    expect(linksOf("Resolução CGIBS nº 6/2026, na redação da Resolução CGIBS nº 13/2026")).toEqual([
      [
        "Resolução CGIBS nº 6/2026",
        `${cgibs}/202604/30084927-res-cgibs-n-6-30-abr-2026-regulamenta-o-ibs.pdf`,
      ],
      [
        "Resolução CGIBS nº 13/2026",
        `${cgibs}/202607/22121010-resolucao-cgibs-n-13-de-22-de-julho-de-2026.pdf`,
      ],
    ]);
    expect(linksOf("Decreto nº 12.955/2026, art. 115, e Decreto nº 13.140/2026")).toEqual([
      ["Decreto nº 12.955/2026", `${decrees}/d12955.htm`],
      ["Decreto nº 13.140/2026", `${decrees}/d13140.htm`],
    ]);
    expect(linksOf("subitem 1.03 da LC 116/2003 (incluído pela LC 227/2026, art. 174)")).toEqual([
      ["LC 116/2003", "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm"],
      ["LC 227/2026", "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp227.htm#art174"],
    ]);
    expect(linksOf("a Resolução do Senado Federal nº 61, de 2026, art. 1º")).toEqual([
      [
        "Resolução do Senado Federal nº 61, de 2026",
        "https://legis.senado.leg.br/norma/44612226/publicacao/44616287",
      ],
    ]);
  });

  it("NFS-e: anexos, notas técnicas e cronograma apontam para a página que os lista", () => {
    const library = "https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica";
    const schedule = `${library}/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009`;
    expect(linksOf("Anexo VIII da NFS-e, NT 007 da NFS-e e NT 009 da NFS-e")).toEqual([
      ["Anexo VIII da NFS-e", `${library}/rtc`],
      ["NT 007 da NFS-e", `${library}/rtc`],
      ["NT 009 da NFS-e", `${library}/rtc`],
    ]);
    expect(linksOf("Cronograma da NT 009 da NFS-e, Release 4")).toEqual([
      ["Cronograma da NT 009 da NFS-e", schedule],
    ]);
    expect(linksOf("Anexo VI da NFS-e, NT 008 da NFS-e e NT 009 sem o nome do documento")).toEqual([]);
  });

  it("NFS-e: Anexo I e comunicados apontam para as páginas do Portal da NFS-e", () => {
    const portal = "https://www.gov.br/nfse/pt-br/";
    expect(linksOf("Anexo I da NFS-e (leiaute 1.02), regra E1582")).toEqual([
      [
        "Anexo I da NFS-e",
        `${portal}biblioteca/documentacao-tecnica/documentacao-atual`,
      ],
    ]);
    const [first, second] = linksOf(
      "Comunicado do CGNFS-e de 07/08/2026 e Comunicado do CGNFS-e de 29/10/2026",
    );
    expect(first?.[1]?.startsWith(portal)).toBe(true);
    expect(second?.[1]?.startsWith(portal)).toBe(true);
    expect(first?.[1]).not.toBe(second?.[1]);
    expect(linksOf("Comunicado do CGNFS-e de 01/01/2026")).toEqual([]);
  });

  it("comunicado conjunto aponta para a página da Fazenda, e só o conferido", () => {
    const [link] = linksOf("Comunicado Conjunto RFB/CGIBS de 23/12/2026");
    expect(link?.[1]).toMatch(/^https:\/\/www\.gov\.br\/fazenda\//);
    expect(linksOf("Comunicado Conjunto RFB/CGIBS de 01/01/2027")).toEqual([]);
  });

  it("anexo da LC 214/2025 aponta para a âncora dele, e só os conferidos", () => {
    expect(linksOf("LC 214/2025, art. 130; LC 214/2025, Anexo III")).toEqual([
      ["LC 214/2025, art. 130", `${LC_214}#art130`],
      ["LC 214/2025, Anexo III", `${LC_214}#anexo3`],
    ]);
    const annexes = ["II", "IX", "X", "XI"].map((name) => `LC 214/2025, Anexo ${name}`);
    expect(linksOf(annexes.join("; ")).map(([, url]) => url)).toEqual(
      ["2", "9", "10", "11"].map((number) => `${LC_214}#anexo${number}`),
    );
    expect(linksOf("LC 214/2025, Anexo I; LC 214/2025, Anexo XIX; Anexo III")).toEqual([]);
  });

  it("os links dos anexos são os do manifesto de packages/dados", () => {
    const { legalExcerpts } = getManifest();
    for (const { title, sourceUrl } of legalExcerpts) {
      expect(linksOf(title).map(([, url]) => url), title).toEqual([sourceUrl]);
    }
  });

  it("lista de artigos vira um link por artigo", () => {
    expect(linksOf("(LC 214/2025, arts. 344, 372 e 473, em compra de Município)")).toEqual([
      ["LC 214/2025, arts. 344", `${LC_214}#art344`],
      ["372", `${LC_214}#art372`],
      ["473", `${LC_214}#art473`],
    ]);
    expect(linksOf("a LC 214/2025 (art. 473, §§ 4º e 6º)")).toEqual([["art. 473", `${LC_214}#art473`]]);
  });

  it.each([
    "LC 123/2006, art. 18",
    "LC 116/2004",
    "LC 214/2025, art. 373",
    "LC 214/2025, art. 0",
    "LC 214/2025, art. 545",
    "LC 214/2025, art. 1234",
    "LC 214/2025, art. 60-A",
    "LC 214/2025",
    "NT 2025.002 v1.60",
    "NT 2025.002 v1.61",
    "NT 2025.002 v1.620",
    "NT 2025.002 v1.62b",
    "NT 2026.011 v1.00",
    "IT 2025.002 v1.72",
    "Ato Conjunto RFB/CGIBS nº 5/2026",
    "Resolução CGIBS nº 7/2026",
    "Resolução CGIBS nº 6/2027",
    "Decreto nº 13.075/2026",
    "Resolução do Senado Federal nº 62, de 2027",
    "ADIs 8.053 e 8.071",
    "https://www.planalto.gov.br/",
  ])("sem endereço estável conferido, %s continua como texto", (text) => {
    expect(linksOf(text)).toEqual([]);
    expect(splitLegalCitations(text).map((part) => part.text).join("")).toBe(text);
  });

  it("em fixtures, catálogo e tabela, só há link oficial e o texto não muda", () => {
    const texts = collectTexts();
    let linkCount = 0;
    for (const text of texts) {
      const parts = splitLegalCitations(text);
      expect(parts.map((part) => part.text).join("")).toBe(text);
      for (const { link } of parts) {
        if (link) {
          linkCount += 1;
          const url = new URL(link.url);
          expect(url.protocol).toBe("https:");
          expect(OFFICIAL_SOURCE_HOSTS).toContain(url.hostname);
          expect(url.username + url.port).toBe("");
        }
      }
    }
    expect(linkCount).toBeGreaterThan(texts.length);
  });

  it("todo artigo da tabela oficial tem link, salvo o que o Planalto traz sem âncora", () => {
    const withoutLink = getAllClassTribs().filter(
      ({ legalBasis }) =>
        legalBasis.lc214Article && linksOf(`LC 214/2025, ${legalBasis.lc214Article}`).length === 0,
    );
    // Os dois citam o art. 412, que não tem âncora própria na página da lei.
    expect(withoutLink.map(({ code }) => code)).toEqual(["410038", "410039"]);
  });

  it("toda tabela do manifesto usada como fonte está em domínio aceito", () => {
    for (const { sourceUrl, documentVersion } of getManifest().entries) {
      expect(OFFICIAL_SOURCE_HOSTS).toContain(new URL(sourceUrl).hostname);
      expect(linksOf(documentVersion)).toEqual([[documentVersion, sourceUrl]]);
    }
  });
});
