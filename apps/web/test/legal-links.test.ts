import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  OFFICIAL_SOURCE_HOSTS,
  auditNfeXml,
  formatLegalBasisSummary,
  splitLegalCitations,
} from "@audita-reforma/core";
import { FindingList, NoticeList } from "../src/components/FindingList";
import { LegalText } from "../src/components/LegalText";
import { RulesSection } from "../src/components/RulesSection";

const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");
const audits = fs
  .readdirSync(FIXTURES_DIR)
  .filter((name) => /^nfe-.*\.xml$/.test(name))
  .map((name) => auditNfeXml(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8")));

const renderText = (text: string) => renderToStaticMarkup(createElement(LegalText, { text }));

const anchorsOf = (html: string) => html.match(/<a [^>]*>/g) ?? [];
const countLinks = (text: string) => splitLegalCitations(text).filter(({ link }) => link).length;

function expectSafeOfficialLinks(html: string): void {
  for (const anchor of anchorsOf(html)) {
    expect(anchor).toContain('target="_blank"');
    expect(anchor).toContain('rel="noopener noreferrer"');
    const url = new URL(/href="([^"]*)"/.exec(anchor)?.[1]?.replaceAll("&amp;", "&") ?? "");
    expect(url.protocol).toBe("https:");
    expect(OFFICIAL_SOURCE_HOSTS).toContain(url.hostname);
  }
}

describe("@audita-reforma/web — base legal com link", () => {
  it("o link diz que abre em nova aba e, no Portal, o que baixa", () => {
    expect(renderText("LC 214/2025, art. 60, § 1º")).toBe(
      '<a href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#art60" target="_blank" rel="noopener noreferrer">LC 214/2025, art. 60<span class="sr-only"> (abre em nova aba)</span></a>, § 1º',
    );
    expect(renderText("NT 2025.002 v1.61")).toContain(">NT 2025.002 v1.61 (PDF)<span");
    expect(renderText("IT 2025.002 v1.71")).toContain(">IT 2025.002 v1.71 (planilha)<span");
  });

  it("citação sem endereço estável continua como texto", () => {
    const text = "LC 227/2026, art. 174; LC 214/2025, art. 373; NT 2026.011 v1.00; ADIs 8.053 e 8.071";
    expect(renderText(text)).toBe(text);
  });

  it("todo achado das fixtures tem link oficial na fundamentação, e só nela", () => {
    const findings = audits.flatMap((audit) => audit.findings);
    for (const finding of findings) {
      const html = renderToStaticMarkup(createElement(FindingList, { findings: [finding] }));
      const [before = "", basis = ""] = html.split("<strong>Fundamentação:</strong>");
      expect(anchorsOf(before)).toEqual([]);
      expect(anchorsOf(basis).length).toBeGreaterThan(0);
      expect(anchorsOf(basis)).toHaveLength(countLinks(formatLegalBasisSummary(finding.legalBasis)));
      expectSafeOfficialLinks(html);
    }
  });

  it("os avisos das fixtures trazem o link na própria mensagem", () => {
    const notices = audits.flatMap((audit) => audit.notices);
    let total = 0;
    for (const notice of notices) {
      const html = renderToStaticMarkup(createElement(NoticeList, { notices: [notice] }));
      expect(anchorsOf(html)).toHaveLength(countLinks(notice.message));
      expect(anchorsOf(html.split("O que fazer:")[1] ?? "")).toEqual([]);
      expectSafeOfficialLinks(html);
      total += anchorsOf(html).length;
    }
    expect(total).toBeGreaterThan(0);
  });

  it("a página de regras usa os mesmos links", () => {
    const html = renderToStaticMarkup(createElement(RulesSection));
    expect(anchorsOf(html).length).toBeGreaterThan(7);
    expectSafeOfficialLinks(html);
  });
});
