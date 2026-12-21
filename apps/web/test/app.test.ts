import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CORE_VERSION } from "@audita-reforma/core";
import { App } from "../src/App";
import { getAppSummary } from "../src/summary";

describe("@audita-reforma/web", () => {
  it("displays the core version in the app summary", () => {
    const summary = getAppSummary();

    expect(summary).toContain("Audita Reforma");
    expect(summary).toContain(CORE_VERSION);
  });

  it("renderiza cabeçalho, garantia verificável de privacidade local, área de entrada e rodapé", () => {
    const html = renderToStaticMarkup(createElement(App));

    expect(html).toContain("Ir para o conteúdo principal");
    expect(html).toContain("Audita Reforma");
    expect(html).toContain("100% no seu navegador");
    expect(html).toContain("connect-src &#x27;none&#x27;");
    expect(html).toContain("Selecionar XMLs");
    expect(html).toContain("Selecionar pasta");
    expect(html).toContain("IT 2025.002 v1.71");
    expect(html).toContain("https://github.com/geriobrito/audita-reforma");
  });
});
