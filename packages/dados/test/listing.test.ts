import { describe, expect, it } from "vitest";
import {
  compareCatalogWithListing,
  formatListingReport,
  parseContentId,
  parseCurrentFiles,
} from "../scripts/listing.mjs";
import { OFFICIAL_LISTING_URL, OFFICIAL_WORKBOOKS } from "../scripts/sources.mjs";

interface Listed {
  readonly id: string;
  readonly title: string;
}

const CATALOG: readonly Listed[] = OFFICIAL_WORKBOOKS.map((workbook) => ({
  id: workbook.sourceUrl.split("conteudo=")[1] ?? "",
  title: `Tabela do IBS e CBS - ${workbook.documentVersion}`,
}));

const link = ({ id, title }: Listed) =>
  `<p><a target="_blank" href="exibirArquivo.aspx?conteudo=${id}"><span class="tituloConteudo">${title}</span></a><br />Descrição<br /></p>`;

/** Página sintética com a mesma estrutura da listagem do Portal. */
function page(current: readonly Listed[], expired: readonly Listed[] = []): string {
  const section = (name: string, files: readonly Listed[]) =>
    `<p class="tituloSessao">${name}</p><div class="indentacaoNormal">${files.map(link).join("")}</div>`;
  return `<html><body><a href="listaConteudo.aspx?tipoConteudo=/NJarYc9nus=">Diversos</a>${section("Vigentes", current)}${section("Vigência expirada", expired)}</body></html>`;
}

const compare = (html: string) =>
  compareCatalogWithListing(OFFICIAL_WORKBOOKS, parseCurrentFiles(html));

describe("listagem de arquivos vigentes do Portal da NF-e", () => {
  it("não avisa nada quando todo o catálogo está em Vigentes", () => {
    const others = [
      { id: "8PcVWd9je0A=", title: "Tabela de Índice de Biocombustível do IBS e CBS" },
      { id: "owT0exphn/8=", title: "Tabela de Alíquotas de FCP por UF" },
    ];
    const result = compare(page([...CATALOG, ...others]));
    expect(result.hasNews).toBe(false);
    expect(result.outdated).toEqual([]);
  });

  it("avisa quando a tabela do catálogo passa para Vigência expirada", () => {
    const old = CATALOG.at(-1)!;
    const next = { id: "NOVA+tabela/1=", title: "Tabela de Alíquotas da CBS - Publicada em 10/01/2027" };
    const result = compare(page([...CATALOG.slice(0, -1), next], [old]));
    expect(result.hasNews).toBe(true);
    expect(result.outdated.map((workbook: { readonly key: string }) => workbook.key)).toEqual(["cbsRateWorkbook"]);
    const report = formatListingReport(result, OFFICIAL_LISTING_URL);
    expect(report).toContain("`pCBS`: IT 2026.002 v.1.00 - Aliquotas da CBS.xlsx");
    expect(report).toContain(
      "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=NOVA+tabela/1=",
    );
  });

  it("avisa quando surge uma tabela de alíquotas do IBS, mesmo sem substituir outra", () => {
    const result = compare(page([...CATALOG, { id: "IBS1=", title: "Tabela de Alíquotas do IBS" }]));
    expect(result.outdated).toEqual([]);
    expect(result.hasNews).toBe(true);
  });

  it.each([
    ["exibirArquivo.aspx?conteudo=aB+/9=", "aB+/9="],
    ["exibirArquivo.aspx?conteudo=aB /9=", "aB+/9="],
    ["exibirArquivo.aspx?conteudo=aB%2b%2F9%3d", "aB+/9="],
    ["exibirArquivo.aspx?conteudo=aB+/9=&amp;x=1", "aB+/9="],
    ["exibirArquivo.aspx?conteudo=a)[x](b", null],
    ["https://exemplo.com/?conteudo=aB", null],
  ])("lê o identificador de %s", (url, expected) => {
    expect(parseContentId(url)).toBe(expected);
  });

  it("neutraliza marcação e menções no título vindo da página", () => {
    const [file] = parseCurrentFiles(
      page([{ id: "A1=", title: "<b>CBS</b> &#64;alguem [x](http://y) `rm`\n&lt;script&gt;" }]),
    );
    expect(file?.title).toBe("CBS alguem x (http://y) rm script");
  });

  it("falha, em vez de silenciar, quando a página muda de formato", () => {
    expect(() => parseCurrentFiles("<html></html>")).toThrow(/Vigentes/);
    expect(() => parseCurrentFiles(page([]))).toThrow(/Nenhum arquivo vigente/);
  });
});
