import fs from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CORE_VERSION } from "@audita-reforma/core";
import { releaseNotes } from "virtual:release-notes";
import { App } from "../src/App";
import { NewsPage } from "../src/components/NewsPage";
import { getAppSummary } from "../src/summary";
import { getView } from "../src/use-view";
import { WEB_VERSION } from "../src/web-batch";

describe("@audita-reforma/web", () => {
  it("displays the core version in the app summary", () => {
    const summary = getAppSummary();

    expect(summary).toContain("Audita Reforma");
    expect(summary).toContain(CORE_VERSION);
  });

  it("informa nos relatórios a versão do package.json", () => {
    const { version } = JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };

    expect(WEB_VERSION).toBe(version);
  });

  it("renderiza marca, navegação, hero, área de conferência e cartões de valor", () => {
    const html = renderToStaticMarkup(createElement(App));

    expect(html).toContain("Ir para o conteúdo principal");
    expect(html).toContain("Audita ");
    expect(html).toContain("Reforma");
    expect(html).toContain("AUDITORIA FISCAL DA REFORMA TRIBUTÁRIA");
    expect(html).toContain("Confira IBS e CBS dos seus XMLs, sem enviar nada para servidor.");
    expect(html).toContain("100% no seu navegador");
    expect(html).toContain("Open source · MIT");
    expect(html).toContain("Tabelas oficiais do Portal NF-e");
    expect(html).toContain("Selecionar XMLs");
    expect(html).toContain("Selecionar pasta");
    expect(html).toContain("NF-e e NFS-e nacional");
    expect(html).toContain("Fundamentação legal");
    expect(html).toContain("Relatório em CSV e JSON");
  });

  it("renderiza todas as seções de conteúdo, regras e links oficiais de contato sem formulário", () => {
    const html = renderToStaticMarkup(createElement(App));

    // Âncoras de navegação e seções
    for (const id of ["conferir", "regras", "privacidade", "sobre", "faq", "contato"]) {
      expect(html).toContain(`id="${id}"`);
    }

    // Regras da NF-e e da NFS-e, derivadas da base legal do núcleo
    for (const code of [
      ...["CR001", "CR002", "CR003", "CR004", "CR005", "CR006", "CR007"],
      ...["CR101", "CR102", "CR103", "CR104", "CR105", "CR106", "CR107", "CR108", "CR109"],
    ]) {
      expect(html).toContain(`>${code}<`);
    }
    expect(html).toContain("LC 214/2025, art. 60");
    expect(html).toContain("LC 227/2026");
    expect(html).toContain("NT 2025.002 v1.62");

    // Privacidade, Sobre e FAQ
    expect(html).toContain("connect-src &#x27;none&#x27;");
    expect(html).toContain("Cuiabá/MT");
    expect(html).toContain("não substitui a validação oficial da SEFAZ");
    expect(html).toContain("NOT_CHECKED");
    expect(html).toContain("não diz nada contra a nota");

    // Contato apenas por GitHub (sem formulário e sem e-mail pessoal/WhatsApp)
    expect(html).not.toContain("<form");
    expect(html).not.toContain("mailto:");
    expect(html).not.toContain("wa.me");
    expect(html).toContain("https://github.com/geriobrito/audita-reforma/issues/new/choose");
    expect(html).toContain("https://github.com/geriobrito/audita-reforma/blob/main/SECURITY.md");
    expect(html).toContain("https://github.com/geriobrito/audita-reforma/security/advisories/new");
    expect(html).toContain("https://github.com/geriobrito/audita-reforma");
  });

  it("abre na conferência e leva às novidades pelo menu e pelo rodapé", () => {
    const html = renderToStaticMarkup(createElement(App));

    expect(html.match(/href="#novidades"/g)).toHaveLength(2);
    expect(html).not.toContain('id="novidades"');
    expect(html).not.toMatch(/class="view" hidden/);
  });

  it("leva à calculadora pelo menu, ao lado de Conferir, pela abertura, pelas perguntas e pelo rodapé", () => {
    const html = renderToStaticMarkup(createElement(App));
    const menu = /<ul class="topnav__list">.*?<\/ul>/.exec(html)?.[0] ?? "";
    const labels = [...menu.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((match) => match[1]);

    expect(labels.slice(0, 2)).toEqual(["Conferir", "Calcular"]);
    expect(html.match(/href="#calculadora"/g)).toHaveLength(4);
    expect(html).toContain('Ainda não tem o XML? <a href="#calculadora">Simule uma operação</a>');
    expect(html).not.toContain('id="calculadora"');
  });

  it("no celular, Contato sai da barra e continua no rodapé", () => {
    const html = renderToStaticMarkup(createElement(App));
    const css = fs.readFileSync(new URL("../src/styles/shell.css", import.meta.url), "utf8");
    const mobileCss = css.slice(css.indexOf("@media screen and (max-width: 760px)"));

    expect(html).toContain('<li class="topnav__item--contact"><a class="topnav__link" href="#contato">');
    expect(mobileCss).toMatch(/\.topnav__item--contact \{\s*display: none;/);
    expect(html.slice(html.indexOf("<footer"))).toContain('href="#contato"');
  });

  it("cada endereço abre a sua tela; as âncoras da página inicial não trocam de tela", () => {
    expect(getView("#calculadora")).toBe("calculator");
    expect(getView("#novidades")).toBe("news");
    for (const hash of ["", "#conferir", "#regras", "#contato"]) {
      expect(getView(hash)).toBe("home");
    }
  });

  it("mostra na tela Novidades cada versão do CHANGELOG, da mais recente à mais antiga", () => {
    const html = renderToStaticMarkup(createElement(NewsPage));
    const versions = [...html.matchAll(/>Versão ([\d.]+)</g)].map((match) => match[1]);

    expect(versions).toEqual(releaseNotes.map((note) => note.version));
    expect(html.match(/Mais recente/g)).toHaveLength(1);
    expect(html).toContain('dateTime="2026-12-21">21/12/2026<');
    expect(html).toContain("<strong>Primeira versão:</strong>");
    expect(html).toContain("<code>CR001</code>");
    expect(html).toContain('href="#conferir"');
    expect(html).toContain("https://github.com/geriobrito/audita-reforma/blob/main/CHANGELOG.md");
  });
});
