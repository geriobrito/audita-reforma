import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { auditNfeXml, buildBatchReport, createInvoiceReportFromAudit } from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import {
  DEFAULT_TOTAL,
  buildGIbsCbs,
  buildGTribSn,
  buildNfe,
  buildSimplesTotal,
} from "./nfe-builder.js";
import type { GIbsCbsOptions, NfeOptions } from "./nfe-builder.js";

const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");
const auditFixture = (name: string): AuditResult =>
  auditNfeXml(fs.readFileSync(path.join(FIXTURES_DIR, `${name}.xml`), "utf8"));

const at = (date: string): string => `${date}T12:00:00-03:00`;
const regime = (crt: number, type?: number | string): string =>
  `<CRT>${crt}</CRT>${type === undefined ? "" : `<tpRegimeIBSCBS>${type}</tpRegimeIBSCBS>`}`;
const PURE = regime(1);
const EXCESS = regime(2);
const HYBRID = regime(1, 1);
const PENDING = regime(3, 2);
const PENDING_EXCESS = regime(3, 3);
const PENDING_HYBRID = regime(3, 4);
const REGULAR = regime(3);

const RATES: GIbsCbsOptions = {
  ibsUfRate: "0.0500",
  ibsUfValue: "0.50",
  ibsMunRate: "0.0500",
  ibsMunValue: "0.50",
  ibsValue: "1.00",
  cbsRate: "10.4000",
  cbsValue: "104.00",
};
const FULL = buildGIbsCbs(RATES);
const ZERO_CBS = buildGIbsCbs({ ...RATES, cbsRate: "0.0000", cbsValue: "0.00" });
const SIMPLES = buildGTribSn();
const ONLY_CBS = buildGTribSn({ ibsValue: null });

/** Total que corresponde ao conteúdo do item, para isolar a conferência dos grupos. */
function buildTotal(inner: string): string {
  const regular = inner.includes("<gIBSCBS>")
    ? DEFAULT_TOTAL.replace("<vIBSUF>1.00", "<vIBSUF>0.50")
        .replace("<vIBSMun>0.00", "<vIBSMun>0.50")
        .replace("<vCBS>9.00", inner.includes("<vCBS>0.00") ? "<vCBS>0.00" : "<vCBS>104.00")
    : "<IBSCBSTot></IBSCBSTot>";
  const simples = inner.includes("<gTribSN>")
    ? buildSimplesTotal(inner.includes("<gIBSSN>") ? "0.10" : "0.00")
    : "";
  return regular.replace("</IBSCBSTot>", `${simples}</IBSCBSTot>`);
}

function audit(emit: string, inner: string, options: Partial<NfeOptions> = {}): AuditResult {
  return auditNfeXml(
    buildNfe({
      cst: "000",
      cClassTrib: "000001",
      issuedAt: at("2027-03-15"),
      prod: emit === REGULAR ? "" : "<cAtivSN>01</cAtivSN>",
      emit,
      inner,
      total: buildTotal(inner),
      ...options,
    }),
  );
}

/** Achados e avisos (com "~"), na ordem do relatório. */
const summarize = ({ findings, notices }: AuditResult): readonly string[] => [
  ...findings.map(({ ruleCode, field }) => `${ruleCode} ${field}`),
  ...notices.map(({ group, itemNumber }) => `~${group}${itemNumber === null ? " (nota)" : ""}`),
];
const MISSING = "CR001 IBSCBS.gTribSN";
const messagesOf = ({ findings, notices }: AuditResult): string =>
  [...findings, ...notices].map(({ message }) => message).join("\n");

describe("Simples Nacional — grupos por regime declarado, desde 01/03/2027", () => {
  it.each<[string, string, string, readonly string[]]>([
    ["puro correto", PURE, SIMPLES, ["~gTribSN"]],
    ["puro sem nenhum grupo", PURE, "", [MISSING]],
    ["puro só com gIBSCBS", PURE, FULL, [MISSING, "~gIBSCBS"]],
    ["puro com os dois grupos", PURE, FULL + SIMPLES, ["~gTribSN", "~gIBSCBS"]],
    ["puro sem o IBS em gTribSN", PURE, ONLY_CBS, ["~gTribSN", "~gTribSN"]],
    ["excesso correto", EXCESS, ZERO_CBS + ONLY_CBS, ["~gTribSN"]],
    ["excesso com CBS cheia", EXCESS, FULL + ONLY_CBS, ["~gTribSN", "~pCBS"]],
    ["excesso com IBS em gTribSN", EXCESS, ZERO_CBS + SIMPLES, ["~gTribSN", "~gTribSN"]],
    ["excesso sem gTribSN", EXCESS, ZERO_CBS, [MISSING]],
    ["excesso sem gIBSCBS", EXCESS, ONLY_CBS, ["CR001 IBSCBS.gIBSCBS", "~gTribSN"]],
    ["híbrido correto", HYBRID, FULL, ["~vBC (nota)"]],
    ["híbrido com CRT 2", regime(2, 1), FULL, ["~vBC (nota)"]],
    ["híbrido com gTribSN", HYBRID, FULL + SIMPLES, ["~gTribSN", "~vBC (nota)"]],
    ["pendente correto", PENDING, FULL + SIMPLES, ["~gTribSN"]],
    ["pendente sem gTribSN", PENDING, FULL, ["~gTribSN"]],
    ["pendente com excesso, correto", PENDING_EXCESS, FULL + ONLY_CBS, ["~gTribSN"]],
    ["pendente com excesso, sem gTribSN", PENDING_EXCESS, FULL, ["~gTribSN"]],
    ["pendente com regime regular", PENDING_HYBRID, FULL, []],
    ["pendente com regime regular e gTribSN", PENDING_HYBRID, FULL + SIMPLES, ["~gTribSN"]],
    ["regime normal", REGULAR, FULL, []],
    ["regime normal com gTribSN", REGULAR, FULL + SIMPLES, ["~gTribSN"]],
  ])("%s", (_label, emit, inner, expected) => {
    expect(summarize(audit(emit, inner))).toEqual(expected);
  });

  it("a falta de gTribSN é erro só do optante, com ato conjunto, resolução e lei", () => {
    const [finding] = audit(PURE, "").findings;
    expect(finding).toMatchObject({ severity: "error", itemNumber: 1, found: "ausente" });
    expect(finding?.message).toContain("A nota declara Simples Nacional sem regime regular");
    expect(finding?.message).not.toContain("Seria rejeitada");
    const basis = finding?.legalBasis.articles.join(" ") ?? "";
    expect(basis).toContain("Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º (redação do Ato Conjunto RFB/CGIBS nº 27/2026");
    expect(basis).toContain("Resolução CGSN nº 140/2018, art. 59, § 4º");
    expect(finding?.legalBasis.technicalNote).toBe("NT 2026.005 v1.01, item 2.3");

    const [notice] = audit(PENDING, FULL).notices;
    expect(notice?.message).toContain("art. 59-A");
    expect(notice?.message).toContain("só cita os optantes");
  });

  it("explica qual é o erro principal e que o grupo a mais é a mesma causa", () => {
    const { findings, notices } = audit(PURE, FULL);
    expect(findings[0]?.message).toContain("é o mesmo problema");
    expect(findings[0]?.action).toContain("troque gIBSCBS por gTribSN");
    expect(notices[0]?.message).toContain("não uma segunda divergência");
    // Com os dois grupos, não há erro a que se referir.
    expect(audit(PURE, FULL + SIMPLES).notices[1]?.message).not.toContain("mesmo problema");
  });

  it("não confere nem soma no impacto o gIBSCBS que não cabe na nota", () => {
    const wrong = buildGIbsCbs({ ...RATES, cbsRate: "9.0000", cbsValue: "1.00" });
    const total = buildTotal(wrong).replace("<vCBS>104.00", "<vCBS>1.00");
    const result = audit(PURE, wrong, { total });
    expect(summarize(result)).toEqual([MISSING, "~gIBSCBS"]);
    const { summary } = buildBatchReport([createInvoiceReportFromAudit("a.xml", "a.xml", result)]);
    expect(summary.totalCbsAbsoluteDifferenceCents).toBe(0n);
    // No híbrido, o mesmo grupo é o devido, e a diferença conta.
    expect(summarize(audit(HYBRID, wrong, { total }))).toEqual([
      "CR004 IBSCBS.gIBSCBS.gCBS.vCBS",
      "CR007 IBSCBS.gIBSCBS.gCBS.pCBS",
      "~vBC (nota)",
    ]);
  });

  it("nota com gTribSN e nota de híbrido nunca saem como conformes", () => {
    for (const date of ["2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01", "2027-12-31"]) {
      for (const emit of [PURE, EXCESS, HYBRID, PENDING, PENDING_EXCESS, PENDING_HYBRID, REGULAR]) {
        const result = audit(emit, FULL + SIMPLES, { issuedAt: at(date) });
        expect(result.notices.map(({ group }) => group)).toContain("gTribSN");
      }
    }
    for (const date of ["2027-01-01", "2027-02-28", "2027-03-01", "2027-12-31"]) {
      expect(audit(HYBRID, FULL, { issuedAt: at(date) }).notices).not.toEqual([]);
    }
  });
});

describe("Simples Nacional — limites do calendário", () => {
  it.each<[string, string, string, readonly (readonly string[])[]]>([
    // 31/12/2026, 01/01/2027, 28/02/2027 e 01/03/2027
    ["puro sem nenhum grupo", PURE, "", [["~gIBSCBS"], ["~gIBSCBS"], ["~gIBSCBS"], [MISSING]]],
    ["puro correto", PURE, SIMPLES, [["~gTribSN"], ["~gTribSN"], ["~gTribSN"], ["~gTribSN"]]],
    ["puro só com gIBSCBS", PURE, buildGIbsCbs(), [[], ["~pCBS (nota)"], ["~pCBS (nota)"], [MISSING, "~gIBSCBS"]]],
    [
      "excesso sem gTribSN, com CBS zero",
      EXCESS,
      buildGIbsCbs({ cbsRate: "0.0000", cbsValue: "0.00" }),
      [["~pCBS"], ["~pCBS (nota)"], ["~pCBS (nota)"], [MISSING, "~pIBSUF", "~pIBSMun"]],
    ],
    ["pendente sem gTribSN", PENDING, FULL, [
      ["~pIBSUF", "~pIBSMun", "~pCBS"],
      ["~pCBS (nota)"],
      ["~pCBS (nota)"],
      ["~gTribSN"],
    ]],
    ["híbrido", HYBRID, FULL, [
      ["~pIBSUF", "~pIBSMun", "~pCBS"],
      ["~pCBS (nota)", "~vBC (nota)"],
      ["~pCBS (nota)", "~vBC (nota)"],
      ["~vBC (nota)"],
    ]],
  ])("%s", (_label, emit, inner, expected) => {
    const days = ["2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01"];
    const total = buildTotal(inner)
      .replace("<vIBSUF>0.50", inner.includes("<vIBSUF>1.00") ? "<vIBSUF>1.00" : "<vIBSUF>0.50")
      .replace("<vIBSMun>0.50", inner.includes("<vIBSMun>0.00") ? "<vIBSMun>0.00" : "<vIBSMun>0.50")
      .replace("<vCBS>104.00", inner.includes("<vCBS>9.00") ? "<vCBS>9.00" : "<vCBS>104.00");
    expect(days.map((day) => summarize(audit(emit, inner, { issuedAt: at(day), total })))).toEqual(expected);
  });

  it("em janeiro e fevereiro, diz que falta ato sobre os valores do Simples", () => {
    const messageAt = (date: string) => audit(PURE, SIMPLES, { issuedAt: at(date) }).notices[0]?.message;
    expect(messageAt("2027-01-01")).toContain("janeiro e fevereiro de 2027");
    expect(messageAt("2027-02-28")).toContain("janeiro e fevereiro de 2027");
    expect(messageAt("2027-03-01")).not.toContain("janeiro e fevereiro");
  });
});

describe("Simples Nacional — datas em lados diferentes de 01/03/2027", () => {
  const moved = (date: string) => `<dhSaiEnt>${at(date)}</dhSaiEnt><finNFe>1</finNFe>`;
  const expected = (date: string) => `<dPrevEntrega>${date}</dPrevEntrega><finNFe>1</finNFe>`;

  it.each([
    ["emissão depois, saída antes", "2027-03-01", moved("2027-02-28")],
    ["emissão antes, saída depois", "2027-02-28", moved("2027-03-01")],
    ["emissão antes, entrega prevista para depois", "2027-02-28", expected("2027-03-01")],
    ["emissão em 2026, entrega prevista para março", "2026-12-20", expected("2027-03-05")],
  ])("%s: aviso, sem erro de combinação", (_label, date, ide) => {
    const options = { issuedAt: at(date), ide };
    for (const [emit, inner] of [[PURE, ""], [EXCESS, ""], [PENDING, ""]] as const) {
      const result = audit(emit, inner, { ...options, cst: "410", cClassTrib: "410001" });
      expect(summarize(result)).toEqual(["~dhEmi (nota)"]);
    }
    const pure = audit(PURE, "", options);
    expect(summarize(pure)).toEqual(["~dhEmi (nota)"]);
    expect(pure.notices[0]?.message).toContain("fato gerador");
    expect(pure.notices[0]?.message).toContain("não permite fechar com segurança a data");
    // Sem IBSCBS, o aviso vai no item, no lugar do erro ou da dispensa.
    const xml = buildNfe({ cst: "000", cClassTrib: "000001", emit: PURE, total: "", ...options });
    const missing = auditNfeXml(xml.replace(/<IBSCBS>.*<\/IBSCBS>/, ""));
    expect(summarize(missing)).toEqual(["~IBSCBS"]);
    expect(missing.notices[0]?.message).toContain("fato gerador");
  });

  it("no regime regular, não diz que 01/03/2027 é o início da obrigação", () => {
    const options = { issuedAt: at("2027-03-01"), ide: moved("2027-02-28") };
    const messageOf = (emit: string) =>
      audit(emit, FULL, options).notices.find(({ group }) => group === "dhEmi")?.message;
    expect(messageOf(HYBRID)).toContain("a partir de quando a exigência é certa");
    expect(messageOf(HYBRID)).not.toContain("início da obrigação");
    expect(messageOf(PURE)).toContain("início da obrigação da NF-e do Simples Nacional");
  });

  it("vale também para gIBSCBSMono do optante", () => {
    const result = audit(PURE, "", {
      issuedAt: at("2027-03-01"),
      ide: moved("2027-02-28"),
      cst: "620",
      cClassTrib: "620006",
    });
    expect(summarize(result)).toEqual(["~gIBSCBSMono", "~dhEmi (nota)"]);
  });

  it("datas do mesmo lado não mudam nada, e data inválida é ignorada", () => {
    for (const ide of [moved("2027-03-20"), expected("2027-04-01"), "<dPrevEntrega>2027-02-30</dPrevEntrega><finNFe>1</finNFe>"]) {
      expect(summarize(audit(PURE, "", { ide }))).toEqual([MISSING]);
    }
  });

  it("não atinge o regime normal nem a conferência dos totais", () => {
    const options = { issuedAt: at("2027-03-01"), ide: moved("2027-02-28") };
    expect(summarize(audit(REGULAR, FULL, options))).toEqual([]);
    const wrong = { ...options, total: `<IBSCBSTot>${buildSimplesTotal("0.11")}</IBSCBSTot>` };
    expect(summarize(audit(PURE, SIMPLES, wrong))).toContain("CR006 IBSCBSTot.gTribSN.vIBSSN");
  });
});

describe("Simples Nacional — CST e finalidade que não sustentam erro", () => {
  it.each([
    ["CST desconhecido", { cst: "999", cClassTrib: "999999" }, "sem um CST da tabela oficial"],
    ["CST ausente", { cst: "", cClassTrib: "000001" }, "sem um CST da tabela oficial"],
    ["CST que não exige tributação", { cst: "410", cClassTrib: "410001" }, "não diz se o grupo é devido"],
  ])("%s: não presume que gTribSN é exigido", (_label, codes, text) => {
    for (const emit of [PURE, EXCESS, PENDING]) {
      const result = audit(emit, "", codes);
      expect(result.findings.map(({ field }) => field)).not.toContain("IBSCBS.gTribSN");
      const notice = result.notices.find(({ group }) => group === "gTribSN");
      expect(notice?.message).toContain(text);
    }
  });

  it("CST 620: gTribSN não é exigido e, se vier, gera aviso", () => {
    const mono = { cst: "620", cClassTrib: "620006" };
    expect(summarize(audit(PURE, "<gIBSCBSMono/>", mono))).toEqual(["~gIBSCBSMono"]);
    const both = audit(PURE, `<gIBSCBSMono/>${SIMPLES}`, mono);
    expect(summarize(both)).toEqual(["~gIBSCBSMono", "~gTribSN"]);
    expect(messagesOf(both)).toContain("tributação monofásica, que usa só gIBSCBSMono");
  });

  it.each([
    ["devolução", "<finNFe>4</finNFe>"],
    ["complementar", "<finNFe>2</finNFe>"],
    ["recusa total", "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>"],
    ["recusa parcial, crédito", "<finNFe>5</finNFe><tpNFCredito>06</tpNFCredito>"],
    ["recusa parcial, débito", "<finNFe>6</finNFe><tpNFDebito>09</tpNFDebito>"],
    ["sem finalidade", ""],
  ])("%s: fora dos erros de combinação, com um aviso por nota", (_label, ide) => {
    expect(summarize(audit(PURE, "", { ide }))).toEqual(["~gTribSN (nota)"]);
    expect(summarize(audit(PURE, FULL, { ide }))).toEqual(["~gTribSN (nota)"]);
    expect(summarize(audit(EXCESS, ZERO_CBS, { ide }))).toEqual(["~gTribSN (nota)"]);
    expect(summarize(audit(PENDING, FULL, { ide }))).toEqual(["~gTribSN (nota)"]);
    expect(summarize(audit(REGULAR, FULL, { ide }))).toEqual([]);
  });
});

describe("Simples Nacional — cAtivSN e tpRegimeIBSCBS", () => {
  it.each<[string, string, string, readonly string[]]>([
    ["ausente", PURE, "", ["~gTribSN", "~cAtivSN"]],
    ["fora da lista", PURE, "<cAtivSN>9</cAtivSN>", ["~gTribSN", "~cAtivSN"]],
    ["não tributável", PURE, "<cAtivSN>90</cAtivSN>", ["~gTribSN"]],
    ["em emitente do regime normal", REGULAR, "<cAtivSN>01</cAtivSN>", ["~gTribSN", "~cAtivSN"]],
  ])("cAtivSN %s", (_label, emit, prod, expected) => {
    expect(summarize(audit(emit, emit === REGULAR ? FULL + SIMPLES : SIMPLES, { prod }))).toEqual(expected);
  });

  it("não repete no relatório o valor de cAtivSN, que vem do XML", () => {
    const result = audit(PURE, SIMPLES, { prod: "<cAtivSN>CONTEUDO-HOSTIL</cAtivSN>" });
    expect(JSON.stringify([result.findings, result.notices])).not.toContain("HOSTIL");
  });

  it("cAtivSN também é pedido no híbrido e no pendente, e só desde 01/03/2027", () => {
    for (const emit of [HYBRID, PENDING_HYBRID]) {
      expect(summarize(audit(emit, FULL, { prod: "" }))).toContain("~cAtivSN");
      expect(summarize(audit(emit, FULL, { prod: "", issuedAt: at("2027-02-28") }))).not.toContain("~cAtivSN");
    }
  });

  it.each([regime(3, 1), regime(1, 2), regime(2, 4), regime(1, 9), regime(3, "constructor")])(
    "%s: avisa que o regime não combina e não confere os grupos",
    (emit) => {
      const { notices, findings } = audit(emit, FULL);
      expect(findings).toEqual([]);
      expect(notices.map(({ group }) => group)).toEqual(["tpRegimeIBSCBS"]);
      expect(notices[0]?.itemNumber).toBeNull();
      expect(audit(emit, FULL, { issuedAt: at("2027-02-28") }).notices.map(({ group }) => group)).toEqual(["pCBS"]);
    },
  );
});

describe("Simples Nacional — fixtures sintéticas", () => {
  it.each<[string, readonly string[]]>([
    ["nfe-simples-puro", ["~gTribSN"]],
    ["nfe-simples-puro-com-regime-regular", [MISSING, "~gIBSCBS"]],
    ["nfe-simples-excesso-sublimite", ["~gTribSN"]],
    ["nfe-simples-excesso-sublimite-cbs-cheia", ["~gTribSN", "~pCBS"]],
    ["nfe-simples-hibrido", ["~vBC (nota)"]],
    ["nfe-simples-pendente-sem-gtribsn", ["~gTribSN"]],
    ["nfe-simples-datas-em-conflito", ["~dhEmi (nota)"]],
    [
      "nfe-simples-total-divergente",
      ["CR006 IBSCBSTot.gTribSN.vIBSSN", "CR006 IBSCBSTot.gTribSN.vCBSSN", "~gTribSN"],
    ],
    ["nfe-cr001-simples-2027-sem-gibscbs", [MISSING, "~cAtivSN"]],
  ])("%s", (name, expected) => {
    expect(summarize(auditFixture(name))).toEqual(expected);
  });
});

it("grupo do item ausente e total informado: o erro do item basta", () => {
  const result = audit(PURE, "", { total: `<IBSCBSTot>${buildSimplesTotal()}</IBSCBSTot>` });
  expect(summarize(result)).toEqual([MISSING]);
});
