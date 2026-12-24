import { describe, expect, it } from "vitest";
import {
  auditNfeXml,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
} from "../src/index.js";
import type { AuditFinding } from "../src/index.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { GIbsCbsOptions } from "./nfe-builder.js";

interface Options {
  readonly issuedAt?: string | null;
  readonly cst?: string;
  readonly cClassTrib?: string;
  readonly ide?: string;
  readonly after?: string;
}

function audit(group: string, options: Options = {}) {
  return auditNfeXml(
    buildNfe({
      cst: options.cst ?? "000",
      cClassTrib: options.cClassTrib ?? "000001",
      inner: `${group}${options.after ?? ""}`,
      ...(options.issuedAt !== undefined ? { issuedAt: options.issuedAt } : {}),
      ...(options.ide !== undefined ? { ide: options.ide } : {}),
    }),
  );
}

/** Artigos citados no achado do campo informado, sem a descrição entre parênteses. */
function citedFor(findings: readonly AuditFinding[], field: string): readonly string[] {
  const finding = findings.find((item) => item.field === `IBSCBS.gIBSCBS.${field}`);
  expect(finding, `achado de ${field}`).toBeDefined();
  return (finding?.legalBasis.articles ?? []).map((article) =>
    article.replace("LC 214/2025, ", "").replace(/ \(.*$/, ""),
  );
}

function cite(gIbsCbs: GIbsCbsOptions, field: string, options: Options = {}): readonly string[] {
  return citedFor(audit(buildGIbsCbs(gIbsCbs), options).findings, field);
}

const PENALTY = "art. 341-F, I e § 3º";
const WAIVER_2026 = "art. 348, § 1º";
const CREDIT = "art. 47, § 2º, I";
const DECLARED = "art. 60, § 1º";
const REDUCTION = "art. 16, parágrafo único";
const REDUCTION_2026 = 'art. 348, III, "a"';
const REDUCTION_2027 = "art. 344, parágrafo único, I";
const CBS_REDUCTION_2027 = "art. 347, § 1º, I";
const CBS_RATE_2027 = "art. 347, com a Resolução do Senado Federal nº 61, de 2026, art. 1º";
const GOV = "art. 472, caput e I";

/** Item do CST 200 (redução oficial de 60%) com os três tributos nas alíquotas informadas. */
function reducedGroup(rates: { uf: string; mun: string; cbs: string }, reduction: string): string {
  const red = (effective: string) =>
    `<gRed><pRedAliq>${reduction}</pRedAliq><pAliqEfet>${effective}</pAliqEfet></gRed>`;
  return (
    "<gIBSCBS><vBC>1000.00</vBC>" +
    `<gIBSUF><pIBSUF>${rates.uf}</pIBSUF>${red("0.0000")}<vIBSUF>0.00</vIBSUF></gIBSUF>` +
    `<gIBSMun><pIBSMun>${rates.mun}</pIBSMun>${red("0.0000")}<vIBSMun>0.00</vIBSMun></gIBSMun>` +
    "<vIBS>0.00</vIBS>" +
    `<gCBS><pCBS>${rates.cbs}</pCBS>${red("0.0000")}<vCBS>0.00</vCBS></gCBS></gIBSCBS>`
  );
}

describe("CR004 e CR005 — fundamentação de cada achado", () => {
  it("cita a multa do art. 341-F só quando a nota declara a menor", () => {
    expect(cite({ cbsValue: "8.00" }, "gCBS.vCBS")).toEqual([
      "art. 346",
      CREDIT,
      DECLARED,
      WAIVER_2026,
      PENALTY,
    ]);
    expect(cite({ cbsValue: "10.00" }, "gCBS.vCBS")).toEqual([
      "art. 346",
      CREDIT,
      DECLARED,
      WAIVER_2026,
    ]);
    expect(cite({ ibsUfValue: "0.50" }, "gIBSUF.vIBSUF")).toContain(PENALTY);
    expect(cite({ ibsUfValue: "1.50" }, "gIBSUF.vIBSUF")).not.toContain(PENALTY);
    // Antes de 2026 não há fato gerador, e portanto não há tributo declarado a menor.
    expect(
      cite({ cbsValue: "8.00" }, "gCBS.vCBS", { issuedAt: "2025-12-01T12:00:00-04:00" }),
    ).not.toContain(PENALTY);
    expect(cite({ cbsValue: "8.00" }, "gCBS.vCBS", { issuedAt: null })).toContain(PENALTY);
    expect(cite({ ibsValue: "0.90" }, "vIBS")).toEqual([CREDIT, DECLARED, WAIVER_2026, PENALTY]);
    expect(cite({ ibsValue: "1.10" }, "vIBS")).toEqual([CREDIT, DECLARED, WAIVER_2026]);
  });

  it("não cita o que a regra não confere: arts. 12, 14, 15 e 473", () => {
    const articles = [
      ...audit(buildGIbsCbs({ cbsValue: "8.00", ibsUfValue: "9.00", ibsValue: "1.00" })).findings,
      ...audit(reducedGroup({ uf: "0.1000", mun: "0.0000", cbs: "0.9000" }, "100.0000"), {
        cst: "200",
        cClassTrib: "200030",
      }).findings,
    ]
      .filter((finding) => finding.ruleCode === "CR004" || finding.ruleCode === "CR005")
      .flatMap((finding) => finding.legalBasis.articles)
      .concat(buildCr004LegalBasis().articles, buildCr005LegalBasis().articles);
    expect(articles.length).toBeGreaterThan(20);
    for (const article of articles) {
      expect(article).not.toMatch(/art\. (12|14|15|473)\b/);
      expect(article).not.toContain("destaque correto");
    }
  });

  it("cita a alíquota de transição só quando o cálculo usou a alíquota da lei", () => {
    expect(cite({ ibsUfValue: "9.00" }, "gIBSUF.vIBSUF")).toContain("art. 343");
    expect(cite({ ibsUfRate: "0.2000", ibsUfValue: "9.00" }, "gIBSUF.vIBSUF")).not.toContain(
      "art. 343",
    );
    expect(
      cite(
        { ibsUfRate: "0.0500", ibsUfValue: "9.00", ibsMunRate: "0.0500", ibsMunValue: "0.50" },
        "gIBSUF.vIBSUF",
        { issuedAt: "2027-03-01T12:00:00-04:00" },
      ),
    ).toEqual(["art. 344", CREDIT, DECLARED]);
    expect(
      cite({ cbsRate: "10.4000", cbsValue: "199.00" }, "gCBS.vCBS", {
        issuedAt: "2027-03-01T12:00:00-04:00",
      }),
    ).toEqual([CBS_RATE_2027, CREDIT, DECLARED]);
    // A lei fixa a CBS de 0,9% só para 2026; os arts. 343 e 346 não alcançam 2025.
    expect(
      cite({ cbsValue: "99.00" }, "gCBS.vCBS", { issuedAt: "2027-03-01T12:00:00-04:00" }),
    ).toEqual([CREDIT, DECLARED]);
    expect(
      cite({ cbsValue: "99.00" }, "gCBS.vCBS", { issuedAt: "2025-12-01T12:00:00-04:00" }),
    ).toEqual([CREDIT, DECLARED]);
    expect(cite({ cbsValue: "99.00" }, "gCBS.vCBS", { issuedAt: null })).toEqual([
      CREDIT,
      DECLARED,
    ]);
  });

  it("cita a redução de alíquota e a regra de transição de cada período", () => {
    const wrongReduction = (issuedAt: string, rates: { uf: string; mun: string; cbs: string }) =>
      audit(reducedGroup(rates, "100.0000"), { cst: "200", cClassTrib: "200030", issuedAt }).findings;

    const in2026 = wrongReduction("2026-12-15T12:00:00-04:00", {
      uf: "0.1000",
      mun: "0.0000",
      cbs: "0.9000",
    });
    const wrongRate = citedFor(in2026, "gCBS.gRed.pRedAliq");
    expect(wrongRate.slice(0, 3)).toEqual([REDUCTION, REDUCTION_2026, DECLARED]);
    expect(wrongRate[3]).toMatch(/^Art\. \d+/);
    expect(citedFor(in2026, "gCBS.vCBS")).toEqual([
      "art. 346",
      REDUCTION,
      REDUCTION_2026,
      CREDIT,
      DECLARED,
      WAIVER_2026,
      PENALTY,
    ]);

    const in2027 = wrongReduction("2027-03-01T12:00:00-04:00", {
      uf: "0.0500",
      mun: "0.0500",
      cbs: "0.9000",
    });
    expect(citedFor(in2027, "gIBSUF.vIBSUF")).toEqual([
      "art. 344",
      REDUCTION,
      REDUCTION_2027,
      CREDIT,
      DECLARED,
      PENALTY,
    ]);
    expect(citedFor(in2027, "gCBS.vCBS")).toEqual([
      REDUCTION,
      CBS_REDUCTION_2027,
      CREDIT,
      DECLARED,
      PENALTY,
    ]);
  });

  it("não cita redução em achado de diferimento nem de devolução", () => {
    const result = audit(
      buildGIbsCbs().replace(
        "<vCBS>",
        "<gDif><pDif>50.0000</pDif><vDif>4.50</vDif></gDif><gDevTrib><vDevTrib>1.00</vDevTrib></gDevTrib><vCBS>",
      ),
    );
    expect(citedFor(result.findings, "gCBS.gDif")).toEqual([DECLARED]);
    expect(citedFor(result.findings, "gCBS.gDevTrib")).toEqual([DECLARED]);
  });

  it("cita o redutor do art. 472 em compra governamental a partir de 2027", () => {
    const govIde =
      "<finNFe>1</finNFe><gCompraGov><tpEnteGov>1</tpEnteGov><pRedutor>25.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>";
    const citeGov = (issuedAt: string, field: string) =>
      cite({ cbsValue: "1.00" }, field, { issuedAt, ide: govIde });

    expect(citeGov("2027-03-01T12:00:00-04:00", "gCBS.gRed")).toEqual([GOV, DECLARED]);
    expect(citeGov("2027-03-01T12:00:00-04:00", "gCBS.vCBS")).toEqual([
      GOV,
      CREDIT,
      DECLARED,
      PENALTY,
    ]);
    expect(citeGov("2026-12-15T12:00:00-04:00", "gCBS.vCBS")).not.toContain(GOV);
  });

  it("cita o art. 473 só no aviso de alíquota de compra governamental", () => {
    const ide =
      "<finNFe>1</finNFe><gCompraGov><tpEnteGov>1</tpEnteGov><pRedutor>25.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>";
    const rateMessage = (options: Options) => {
      const { findings, notices } = audit(buildGIbsCbs(), options);
      const finding = findings.find(({ field }) => field.endsWith(".pCBS"));
      return (finding ?? notices.find((notice) => notice.group === "pCBS"))?.message;
    };

    expect(rateMessage({ issuedAt: "2027-03-01T12:00:00-04:00", ide })).toMatch(
      /art(s)?\. .*473/,
    );
    expect(rateMessage({ issuedAt: "2027-03-01T12:00:00-04:00" })).not.toContain("art. 473");
  });

  it("cita o artigo do crédito presumido deduzido de vIBS, conforme o código", () => {
    const citeCredit = (code: string) =>
      cite({ ibsValue: "5.00" }, "vIBS", {
        after:
          `<gCredPresOper><vBCCredPres>1000.00</vBCCredPres><cCredPres>${code}</cCredPres>` +
          "<gIBSCredPres><pCredPres>0.0100</pCredPres><vCredPres>0.10</vCredPres></gIBSCredPres></gCredPresOper>",
      });
    expect(citeCredit("04")[0]).toBe("art. 171, § 2º");
    expect(citeCredit("07")[0]).toBe("art. 444, § 2º");
    expect(citeCredit("11")[0]).toBe("art. 462, § 2º");
    expect(citeCredit("01")[0]).toBe(CREDIT);
  });
});

describe("CR004 e CR005 — fundamentação geral, usada no catálogo de regras", () => {
  it("reúne tudo o que cada regra pode citar, com a condição de cada artigo", () => {
    const cbs = buildCr004LegalBasis().articles.join("\n");
    expect(cbs).toContain("art. 346");
    expect(cbs).toContain("art. 472");
    expect(cbs).toContain("declarado a menor");
    expect(cbs).not.toContain("art. 343");

    const ibs = buildCr005LegalBasis().articles.join("\n");
    for (const article of ["art. 343", "art. 344", "art. 171", "art. 444", "art. 462", "art. 348"]) {
      expect(ibs).toContain(article);
    }
    expect(ibs).not.toContain("art. 346");
  });
});
