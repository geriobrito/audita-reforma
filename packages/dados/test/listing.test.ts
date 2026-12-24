import { describe, expect, it } from "vitest";
import { BlockedDownloadError } from "../scripts/download.mjs";
import {
  compareCatalogWithListing,
  formatExternalLinks,
  formatListingReport,
  inspectNewFiles,
  parseContentId,
  parseCurrentFiles,
  parseExternalLinks,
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
  compareCatalogWithListing(OFFICIAL_WORKBOOKS, parseCurrentFiles(html), parseExternalLinks(html));

/** Página com o catálogo completo e um link a mais em "Vigentes". */
const pageWithLink = (href: string, title: string) =>
  page(CATALOG).replace(
    '<div class="indentacaoNormal">',
    `<div class="indentacaoNormal"><p><a href="${href}">${title}</a></p>`,
  );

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
    const old = CATALOG.find(({ title }) => title.includes("IT 2026.002"))!;
    const next = { id: "NOVA+tabela/1=", title: "Tabela de Alíquotas da CBS - Publicada em 10/01/2027" };
    const result = compare(page([...CATALOG.filter((file) => file !== old), next], [old]));
    expect(result.hasNews).toBe(true);
    expect(result.outdated.map((workbook: { readonly key: string }) => workbook.key)).toEqual(["cbsRateWorkbook"]);
    const report = formatListingReport(result, OFFICIAL_LISTING_URL);
    expect(report).toContain("`pCBS`: IT 2026.002 v.2.00 - Aliquotas da CBS.xlsx");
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
    ["https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=aB", "aB"],
    ["https://exemplo.com/portal/exibirArquivo.aspx?conteudo=aB", null],
    ["//exemplo.com/exibirArquivo.aspx?conteudo=aB", null],
    ["https://www.nfe.fazenda.gov.br@exemplo.com/exibirArquivo.aspx?conteudo=aB", null],
    ["https://www.nfe.fazenda.gov.br/x?u=exibirArquivo.aspx?conteudo=aB", null],
    ["javascript:abrir('exibirArquivo.aspx?conteudo=aB')", null],
  ])("lê o identificador de %s", (url, expected) => {
    expect(parseContentId(url)).toBe(expected);
  });

  it("link de outro domínio com o mesmo identificador não vale como arquivo do catálogo", () => {
    const moved = CATALOG.at(-1)!;
    const html = page(CATALOG.slice(0, -1)).replace(
      '<div class="indentacaoNormal">',
      `<div class="indentacaoNormal"><a href="https://exemplo.invalid/portal/exibirArquivo.aspx?conteudo=${moved.id}">${moved.title}</a>`,
    );
    const result = compare(html);
    expect(result.outdated).toHaveLength(1);
    expect(result.externalLinks).toHaveLength(1);
  });

  it("link externo de IBS/CBS vira aviso, e nunca download", async () => {
    const html = pageWithLink("https://exemplo.invalid/cbs`.xlsx?a=1&amp;b=`2", "Tabela da CBS @todos");
    const result = compare(html);
    expect(result.hasNews).toBe(true);
    expect(result.uncatalogued).toEqual([]);
    const downloads: string[] = [];
    await inspectNewFiles(result.uncatalogued, async (url: string) => {
      downloads.push(url);
      return Buffer.from("");
    });
    expect(downloads).toEqual([]);

    const report = formatListingReport(result, OFFICIAL_LISTING_URL);
    expect(report).toContain("### Links de IBS/CBS fora do domínio oficial");
    expect(report).toContain("- Tabela da CBS todos: `https://exemplo.invalid/cbs%60.xlsx?a=1&b=2`\n");
    expect(formatExternalLinks(result.externalLinks).join("\n")).toContain("não abriu nem baixou");
  });

  it.each([
    ["título sem IBS nem CBS", "https://exemplo.invalid/x", "Tabela de benefícios fiscais"],
    ["domínio oficial", "listaConteudo.aspx?tipoConteudo=1", "Documentos do IBS e CBS"],
    ["endereço que não é da web", "javascript:void(0)", "Tabela da CBS"],
  ])("não avisa link: %s", (_label, href, title) => {
    const result = compare(pageWithLink(href, title));
    expect(result.externalLinks).toEqual([]);
    expect(result.hasNews).toBe(false);
    expect(formatExternalLinks(result.externalLinks)).toEqual([]);
  });

  it("não avisa link externo fora da seção Vigentes", () => {
    const outside = '<a href="https://exemplo.invalid/x">Tabela da CBS</a>';
    const html = page(CATALOG).replace("<body>", `<body>${outside}`);
    expect(parseExternalLinks(html)).toEqual([]);
  });

  it("informa tamanho e SHA-256 dos arquivos novos do domínio oficial", async () => {
    const files = ["A1=", "B2=", "C3="].map((id) => ({ id, title: `Tabela da CBS ${id}` }));
    const requested: string[] = [];
    const inspected = await inspectNewFiles(files, async (url: string) => {
      requested.push(url);
      if (url.endsWith("B2=")) {
        throw new BlockedDownloadError("excede");
      }
      if (url.endsWith("C3=")) {
        throw new Error("timeout");
      }
      return Buffer.from("abc");
    });
    expect(requested[0]).toBe("https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=A1=");
    const report = formatListingReport(
      { outdated: [], uncatalogued: inspected, externalLinks: [] },
      OFFICIAL_LISTING_URL,
    );
    expect(report).toContain(
      "conteudo=A1= (3 bytes, SHA-256 `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`)",
    );
    expect(report).toContain("conteudo=B2= (**download recusado:**");
    expect(report).toContain("conteudo=C3= (não foi possível baixar nesta execução)");
  });

  it("limita a quantidade de arquivos baixados por execução", async () => {
    const files = Array.from({ length: 12 }, (_, index) => ({ id: `A${index}=`, title: "CBS" }));
    let downloads = 0;
    const inspected = await inspectNewFiles(files, async () => {
      downloads += 1;
      return Buffer.from("abc");
    });
    expect(downloads).toBe(10);
    expect(inspected).toHaveLength(12);
    expect(inspected.at(-1)?.inspection).toContain("limite de arquivos");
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
