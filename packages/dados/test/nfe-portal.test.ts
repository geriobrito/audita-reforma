import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { KNOWN_PATH, formatKnown, parseKnown, readKnown } from "../scripts/nfe/known.mjs";
import {
  parseContentId,
  parseListPage,
  parseNotices,
  parseSchedule,
  readFileName,
} from "../scripts/nfe/portal.mjs";
import { takeSnapshot, toFileSource } from "../scripts/nfe/read.mjs";
import { isAllowedUrl } from "../scripts/nfe/sources.mjs";
import {
  compareVersions,
  findPreviousVersion,
  isReformRelated,
  isRelatedNotice,
  parseDocument,
  parsePublished,
} from "../scripts/nfe/titles.mjs";
import {
  LIST_PAGES,
  NOTICES_PAGE,
  SCHEDULE_PAGE,
  findPage,
  link,
  listPage,
  noticesPage,
  schedulePage,
  toFileUrl,
} from "./nfe-pages.js";

const parse = (pageId: string, html: string) => parseListPage(Buffer.from(html), findPage(pageId));

describe("páginas do Portal da NF-e", () => {
  it.each([
    ["exibirArquivo.aspx?conteudo=aB+/9=", "aB+/9="],
    ["exibirArquivo.aspx?conteudo=aB /9=", "aB+/9="],
    ["exibirArquivo.aspx?conteudo= aB9=", "+aB9="],
    ["exibirArquivo.aspx?conteudo=aB%2b%2F9%3d", "aB+/9="],
    ["exibirArquivo.aspx?conteudo=aB+/9=&amp;x=1", "aB+/9="],
    ["exibirArquivo.aspx?conteudo=a)[x](b", null],
    ["https://exemplo.invalid/?conteudo=aB", null],
    ["https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=aB", "aB"],
    ["https://exemplo.invalid/portal/exibirArquivo.aspx?conteudo=aB", null],
    ["//exemplo.invalid/exibirArquivo.aspx?conteudo=aB", null],
    ["https://www.nfe.fazenda.gov.br@exemplo.invalid/portal/exibirArquivo.aspx?conteudo=aB", null],
    ["https://www.nfe.fazenda.gov.br/x?u=exibirArquivo.aspx?conteudo=aB", null],
    ["javascript:abrir('exibirArquivo.aspx?conteudo=aB')", null],
  ])("lê o identificador de %s", (url, expected) => {
    expect(parseContentId(url)).toBe(expected);
  });

  it("separa o que está em vigor do que expirou, sem ler menu nem rodapé", () => {
    const result = parse(
      "tabelas",
      listPage("tabelas", [{ id: "A1=", title: "Tabela da CBS", description: "IT 2026.002" }], {
        expired: [
          { id: "B2=", title: "Tabela antiga" },
          { id: "A1=", title: "Repetida" },
        ],
        extra: link("https://exemplo.invalid/cbs.xlsx", "Tabela da CBS") + link("javascript:x()", "CBS"),
      }),
    );
    expect(result.files).toEqual([
      { id: "A1=", title: "Tabela da CBS", description: "IT 2026.002", isCurrent: true },
      { id: "B2=", title: "Tabela antiga", description: "Descrição", isCurrent: false },
    ]);
    expect(result.externalLinks).toEqual([
      { url: "https://exemplo.invalid/cbs.xlsx", title: "Tabela da CBS" },
    ]);
  });

  it("lê a página sem seções, em que tudo está em vigor", () => {
    const { files } = parse("atos-conjuntos", listPage("atos-conjuntos", [{ id: "A1=", title: "Ato nº 1" }]));
    expect(files).toEqual([expect.objectContaining({ id: "A1=", isCurrent: true })]);
  });

  it("neutraliza marcação, menção e marcador no título", () => {
    const title = "<b>CBS</b> &#64;alguem [x](http://y) `rm`\n&lt;!-- robo-nfe:fim --&gt; #1";
    expect(parse("tabelas", listPage("tabelas", [{ id: "A1=", title }])).files[0]?.title).not.toMatch(
      /[@<>[\]`#\n]/,
    );
  });

  it("falha, em vez de silenciar, quando a página muda de formato", () => {
    expect(() => parse("tabelas", "<html></html>")).toThrow(/conteúdo esperado/);
    expect(() => parse("tabelas", listPage("notas-tecnicas", [{ id: "A1=", title: "x" }]))).toThrow(
      /seção "Vigentes"/,
    );
    expect(() => parse("tabelas", listPage("tabelas", []))).toThrow(/nenhum arquivo em vigor/);
    expect(() => parseNotices(Buffer.from(noticesPage([])))).toThrow(/nenhum aviso/);
    const broken = noticesPage([{ id: 1, title: "x" }]).replace("24/12/2026 -", "ontem");
    expect(() => parseNotices(Buffer.from(broken))).toThrow(/formato desconhecido/);
    expect(() => parseSchedule(Buffer.from(schedulePage({})))).toThrow(/tabela do cronograma/);
  });

  it("lê os avisos, com data, título e hash do texto visível", () => {
    const [first, second] = parseNotices(
      Buffer.from(noticesPage([{ id: 9, title: "Publicada a NT" }, { id: 8, title: "Outro" }])),
    );
    expect(first).toMatchObject({ id: 9, published: "2026-12-24", title: "Publicada a NT" });
    expect(first?.text).toBe("Texto do aviso.");
    expect(second?.sha256).not.toBe(first?.sha256);
  });

  it("transforma cada linha da tabela do cronograma em uma linha com a data", () => {
    const row = { document: "NF-e", scope: "Importação.", layout: "Publicado" };
    expect(parseSchedule(Buffer.from(schedulePage({ "1º de janeiro de 2027": [row] })))).toEqual([
      "Cronograma",
      "Consulte os prazos.",
      "Início 1º de janeiro de 2027",
      "Início 1º de janeiro de 2027: NF-e | Importação. | Publicado",
    ]);
  });

  it.each([
    ["attachment; filename=Tabela.xlsx", "Tabela.xlsx"],
    ['attachment; filename="Tabela da CBS.xlsx"; size=1', "Tabela da CBS.xlsx"],
    [Buffer.from("attachment; filename=Alíquotas.xlsx").toString("latin1"), "Alíquotas.xlsx"],
    ["attachment; filename=Al\u00edquotas.xlsx", "Alíquotas.xlsx"],
    ["attachment", null],
  ])("lê o nome do arquivo em %s", (value, expected) => {
    expect(readFileName(new Headers({ "content-disposition": value }))).toBe(expected);
  });

  it("não aceita página de erro nem arquivo vazio no lugar do documento", () => {
    const { parse: read } = toFileSource({ id: "A1=", title: "NT", pageId: "notas-tecnicas" });
    for (const content of ["", "<html>erro</html>", "\r\n<!DOCTYPE html><html>", "\uFEFF<?xml version='1.0'?>"]) {
      expect(() => read(Buffer.from(content), new Headers())).toThrow(/vazio|não é o arquivo/);
    }
    expect(read(Buffer.from("%PDF-1.7"), new Headers())).toMatchObject({ size: 8, fileName: null });
  });

  it.each([
    "http://www.nfe.fazenda.gov.br/portal/x",
    "https://www.nfe.fazenda.gov.br/arearestrita/x",
    "https://www.nfe.fazenda.gov.br/portal/../arearestrita/x",
    "https://www.nfe.fazenda.gov.br.exemplo.invalid/portal/x",
    "https://a@www.nfe.fazenda.gov.br/portal/x",
    "https://www.gov.br/receitafederal/pt-br/outra",
  ])("não permite %s", (url) => {
    expect(isAllowedUrl(url)).toBe(false);
  });
});

describe("títulos do Portal da NF-e", () => {
  it.each([
    ["Nota Técnica 2025.002 v1.62 - Publicada em 24/12/2026", "2025.002", "1.62"],
    ["Nota Técnica 2025.002.v.1.20 - Publicada em 30/07/2025", "2025.002", "1.20"],
    ["Nota Técnica NT2023.002 v1.02", "2023.002", "1.02"],
    ["Nota Técnica 2026.002 v.1.10a - Publicada em 25/08/2026", "2026.002", "1.10a"],
    ["Informe Técnico 2023.003.1.08 - Publicado em 05/12/2025", "2023.003", "1.08"],
    ["Informe Técnico 2024.001 - v. 1.00 - CORRIGIDO em 09/12/24", "2024.001", "1.00"],
    ["Tabela (cClassTrib) - Referente ao IT 2025.002.v.1.80", "2025.002", "1.80"],
    ["Nota Técnica 2009.004 - Publicada em 30/11/2010", "2009.004", null],
    ["Tabela de Alíquotas da CBS - Publicada em 24/12/2026", null, null],
  ])("lê número e versão de %s", (title, number, version) => {
    expect(parseDocument(title)).toEqual({ number, version });
  });

  it("lê a data de publicação só quando o título a declara", () => {
    expect(parsePublished("NT 2025.002 v1.62 - Publicada em 24/12/2026")).toBe("2026-12-24");
    expect(parsePublished("Ato nº 12, de 9 de dezembro de 2026")).toBeNull();
  });

  it("ordena versões por número, e não por texto, e acha a anterior", () => {
    expect(["1.10a", "1.9", "2.00", "1.10"].sort(compareVersions)).toEqual(["1.9", "1.10", "1.10a", "2.00"]);
    const titles = ["NT 2025.002 v.1.61", "NT 2025.002 v1.62", "NT 2025.002 v1.63", "NT 2026.001 v1.62b"];
    expect(findPreviousVersion({ number: "2025.002", version: "1.63" }, titles)).toBe("1.62");
    expect(findPreviousVersion({ number: "2026.013", version: "1.00" }, titles)).toBeNull();
    expect(findPreviousVersion({ number: null, version: null }, titles)).toBeNull();
  });

  it("separa o que trata da reforma do que fica só no resumo", () => {
    for (const title of ["Tabela do IBS", "cClassTribIS", "Imposto Seletivo", "CRÉDITO PRESUMIDO", "RTC"]) {
      expect(isReformRelated(title)).toBe(true);
    }
    for (const title of ["Tabela de CFOP", "Tabela de Municípios", "Meios de pagamento", "EPEC"]) {
      expect(isReformRelated(title)).toBe(false);
    }
    expect(isRelatedNotice({ title: "Publicada NT de EPEC", text: "Vide a nota." })).toBe(false);
    expect(isRelatedNotice({ title: "Comunica alteração de datas de implantação", text: "" })).toBe(true);
  });
});

describe("lista do que já foi revisado na NF-e", () => {
  const empty = { externalLinks: [], schedule: ["a"], checkedAt: "2026-12-25" };
  const notices = [{ id: 1, title: "Aviso", sha256: "a".repeat(64) }];
  const pages = Object.fromEntries(LIST_PAGES.map(({ id }) => [id, [{ id: "A1=", title: "Título" }]]));

  it("grava um registro por linha e lê de volta o mesmo conteúdo", () => {
    const text = formatKnown({ ...empty, pages, notices });
    expect(parseKnown(text)).toEqual({ ...empty, pages, notices });
    expect(text.split("\n").filter((line) => line.includes('"id"'))).toHaveLength(LIST_PAGES.length + 1);
  });

  it("recusa lista incompleta ou fora do formato", () => {
    for (const change of [
      { pages: {} },
      { pages: { ...pages, tabelas: [{ id: "A1=", title: "x", size: 1, sha256: "curto" }] } },
      { notices: [] },
      { schedule: [] },
    ]) {
      expect(() => parseKnown(JSON.stringify({ ...empty, pages, notices, ...change }))).toThrow(/formato/);
    }
  });

  it("a lista versionada é válida, sem repetição e no formato do próprio comando", () => {
    const known = readKnown();
    const raw = fs.readFileSync(KNOWN_PATH, "utf8").replaceAll("\r\n", "\n");
    expect(raw).toBe(formatKnown(known));
    for (const { id } of LIST_PAGES) {
      const ids = known.pages[id].map((file: { readonly id: string }) => file.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("não grava nada quando alguma fonte não foi lida", async () => {
    const replies: Record<string, string> = {
      ...Object.fromEntries(LIST_PAGES.map(({ id, url }) => [url, listPage(id, [{ id: "A1=", title: "CBS" }])])),
      [NOTICES_PAGE.url]: noticesPage([{ id: 1, title: "Aviso" }]),
      [SCHEDULE_PAGE.url]: schedulePage({ "2027": [{ document: "NF-e", scope: "x", layout: "y" }] }),
      [toFileUrl("A1=")]: "%PDF-1.7",
    };
    const options = {
      sleepFn: async () => {},
      fallbackFn: async () => Promise.reject(new Error("curl")),
      fetchFn: async (url: string) =>
        replies[url] === undefined ? new Response(null, { status: 500 }) : new Response(replies[url]),
    };
    const snapshot = await takeSnapshot(options);
    expect(snapshot.pages.tabelas).toEqual([
      { id: "A1=", title: "CBS", size: 8, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) },
    ]);
    delete replies[SCHEDULE_PAGE.url];
    await expect(takeSnapshot(options)).rejects.toThrow(/Lista não gravada.*Cronograma.*HTTP 500/);
  });
});
