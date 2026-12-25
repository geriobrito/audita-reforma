import { describe, expect, it } from "vitest";
import { hashRows, parseLawPage } from "../scripts/nfse/law.mjs";
import { tokenizeHtml } from "../scripts/robot/html.mjs";
import { ANNEX_ROWS, EXCERPTS, ITEM_141, lawPage } from "./law-pages.js";

/** Uma linha por item: o texto como está, e as tags como `+nome` e `-nome`. */
const read = (html: string) =>
  tokenizeHtml(html).map(({ type, name, text }) => (type === "text" ? text : `${type === "open" ? "+" : "-"}${name}`));

const readExcerpt = (page: Buffer, id: string) => {
  const reading = parseLawPage(page, EXCERPTS).get(id) as { ok: boolean; rows?: string[]; sha256?: string };
  return { ...reading, rows: reading.rows ?? [] };
};
const ANNEX = "lc-214-2025-anexo-3";
const HASHES = new Map(EXCERPTS.map(({ id, sha256 }) => [id, sha256]));

describe("leitor de HTML dos robôs", () => {
  it.each([
    ["script com tag dentro", "a<script>x<iframe src=y></iframe><b></script>b", ["a", "b"]],
    ["fechamento com espaço, atributo e maiúsculas", "a<SCRIPT>x</script foo='1' >b", ["a", "b"]],
    ["nome parecido não fecha o script", "a<script>x</scripts>y</script>b", ["a", "b"]],
    ["iframe e style", "a<iframe src=x><p>y</iframe><style>p{}<!--</style>b", ["a", "b"]],
    ["script sem fechamento esconde o resto", "a<script>b<p>c", ["a"]],
    ["tag partida por outra", "<scr<script>ipt>x", ["+scr<script", "ipt>x"]],
    ["iframe dentro de iframe", "<ifr<iframe></iframe>ame src=x>", ["+ifr<iframe", "ame src=x>"]],
    ["comentário dentro da tag não some", "<ifr<!-- -->ame src=x>", ["+ifr<!--", "ame src=x>"]],
    ["maior dentro de aspas", `<p title="a>b<script>" class='>'>c</p>`, ["+p", "c", "-p"]],
    ["menor solto no texto", "1 < 2 <3 <<b>x", ["1 < 2 <3 <", "+b", "x"]],
    ["tag sem fim", "a<iframe src=x", ["a"]],
    ["aspas sem fim", `a<p title="b>c</p>`, ["a"]],
    ["comentários", "a<!-- <p> -->b<!-->c<!--->d<!-- x --!>e<!-- <b>", ["a", "b", "c", "d", "e"]],
    ["declarações", "<!DOCTYPE html>a<?xml x?>b</ x>c<![if x]>d", ["a", "b", "c", "d"]],
    ["entidade não vira tag", "&lt;script&gt;x", ["&lt;script&gt;x"]],
  ])("%s", (_name, html, expected) => {
    expect(read(html)).toEqual(expected);
  });

  it("lê atributos com, sem e entre aspas, e vale o primeiro repetido", () => {
    const [tag] = tokenizeHtml(`<A NAME = "um" name='dois' data-name=x/y checked/>`);
    expect(tag).toMatchObject({ type: "open", name: "a" });
    expect([...(tag?.attributes ?? [])]).toEqual([
      ["name", "um"],
      ["data-name", "x/y"],
      ["checked", ""],
    ]);
  });

  it("não degrada com milhões de caracteres malformados", () => {
    for (const piece of ["<", "<a ", "<!--", "<script>", "<script", "<a b='", '<a b="" ', "</", "<<iframe>"]) {
      const start = performance.now();
      tokenizeHtml(piece.repeat(300_000));
      expect(performance.now() - start, piece).toBeLessThan(3_000);
    }
  });
});

describe("LC 214 no Planalto: página maliciosa ou malformada", () => {
  it.each([
    ["script aninhado", "<script>var a = '<script><table><tr><td>falso</td></tr></table>';</script>"],
    ["iframe com tabela", "<iframe src=x><table><tr><td>falso</td></tr></table></iframe>"],
    ["estilo com âncora", "<style><a name=anexo3></a></style>"],
    ["comentário com âncora e tabela", "<!-- <a name=anexo3></a><table><tr><td>falso</td></tr></table> -->"],
    ["âncora dentro de atributo", `<img alt='<a name="anexo3"></a><table><tr><td>falso</td></tr></table>'>`],
    ["âncora com outro atributo", `<a data-name="anexo3" title="name=anexo3"></a>`],
  ])("%s fora do trecho não muda a leitura", (_name, otherText) => {
    const page = lawPage({ otherText });
    for (const [id, sha256] of HASHES) {
      expect(readExcerpt(page, id).sha256).toBe(sha256);
    }
  });

  it("marcação escondida dentro da célula não entra no texto nem parte a palavra", () => {
    const hidden = "cirúr<script>alert('<td>')</script><iframe><td>x</iframe><!-- </td> -->gicos";
    const rows = [ANNEX_ROWS[0], ["1", `Serviços ${hidden}`, "1.2301.11.00"], ANNEX_ROWS[2]];
    expect(readExcerpt(lawPage({ rows }), ANNEX).sha256).toBe(HASHES.get(ANNEX));
  });

  it.each([
    "<<script></script>iframe src=x onerror=alert(1)>",
    "<<b></b>iframe src=x>",
    "<ifr<iframe></iframe>ame src=x>",
    "<scr<script>ipt>alert(1)</scr</script>ipt>",
    "<<<iframe>>iframe>",
    "&lt;iframe src=x&gt;",
    "&#60;script&#62;alert(1)&#x3c;/script&#x3E;",
    "&lt<b></b>;iframe>",
    "&amp;lt;iframe&amp;gt;",
    "< iframe>",
  ])("a entrada %s nunca vira tag no resultado e muda o hash", (attack) => {
    const page = lawPage({
      rows: [...ANNEX_ROWS, ["3", `Item ${attack}`, "1.2303"]],
      item141: `${ITEM_141} ${attack}`,
    });
    for (const [id, sha256] of HASHES) {
      const reading = readExcerpt(page, id);
      expect(reading.rows.join("\n")).not.toMatch(/[<>]/);
      expect(reading.sha256).not.toBe(sha256);
    }
  });

  it("sinal de menor no texto da lei continua visível na comparação", () => {
    const rowsWith = (text: string) => readExcerpt(lawPage({ rows: [["1", text, "x"]] }), ANNEX).rows;
    expect(rowsWith("peso &lt; 5 kg")).toEqual(["1 | peso ‹ 5 kg | x"]);
    expect(rowsWith("peso < 5 kg")).toEqual(["1 | peso ‹ 5 kg | x"]);
    expect(hashRows(rowsWith("peso 5 kg"))).not.toBe(hashRows(rowsWith("peso &lt; 5 kg")));
  });

  it.each(["<script>", "<iframe>", "<style>", "<!--", '<p title="'])(
    "%s sem fim antes da lei é falha de leitura, e não ausência de mudança",
    (opening) => {
      const html = lawPage().toString("latin1").replaceAll('"', "").replace("<body>", `<body>${opening}`);
      expect(() => parseLawPage(Buffer.from(html, "latin1"), EXCERPTS)).toThrow("a página não traz o texto da lei");
    },
  );
});
