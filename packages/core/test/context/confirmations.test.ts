import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CoreError,
  auditXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  formatReportAsCsv,
  formatReportAsJson,
  sumItemTaxDifferences,
} from "../../src/index.js";
import type { AuditResult, ContextConfirmation } from "../../src/index.js";
import { keepErrors } from "../../src/context/effects.js";
import { buildNfse } from "../nfse-builder.js";
import type { NfseOptions } from "../nfse-builder.js";
import { nfeWithoutGroup } from "../registry/scenario-parts.js";
import { COMBINATIONS, auditWithAnswers, prepareAudit, serialize } from "../support/context.js";

const CNPJ = "00000000000191";
const OTHER_CNPJ = "00000000000272";
const CPF = "00000000191";

const regular = (
  scope: Extract<ContextConfirmation, { question: "issuerRegime" }>["scope"],
): ContextConfirmation => ({ question: "issuerRegime", answer: "regular", scope });
const inMonths = (firstMonth: number, lastMonth = firstMonth, issuerTaxId = CNPJ, year = 2026) =>
  regular({ issuerTaxId, year, firstMonth, lastMonth });

const nfeOf = (emit: string, date: string | null) => nfeWithoutGroup({ emit })(date);
const nfeOfCnpj = (date: string | null, cnpj = CNPJ) => nfeOf(`<CNPJ>${cnpj}</CNPJ>`, date);
const isReached = (
  xml: string,
  confirmations: readonly ContextConfirmation[],
  noteId?: string,
): boolean =>
  auditXml(xml, { confirmations, ...(noteId !== undefined ? { noteId } : {}) }).confirmations !==
  undefined;

describe("alcance do regime: emitente e período", () => {
  it("vale do primeiro ao último dia do período", () => {
    const scope = [inMonths(9, 11)];
    const dates = ["2026-08-31", "2026-09-01", "2026-10-15", "2026-11-30", "2026-12-01"];
    expect(dates.map((date) => isReached(nfeOfCnpj(date), scope))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
  });

  it("não atinge outro emitente, outro ano nem nota sem data", () => {
    expect(isReached(nfeOfCnpj("2026-10-15"), [inMonths(10)])).toBe(true);
    expect(isReached(nfeOfCnpj("2026-10-15", OTHER_CNPJ), [inMonths(10)])).toBe(false);
    expect(isReached(nfeOfCnpj("2027-10-15"), [inMonths(10)])).toBe(false);
    expect(isReached(nfeOfCnpj("2025-10-15"), [inMonths(10)])).toBe(false);
    expect(isReached(nfeOfCnpj(null), [inMonths(1, 12)])).toBe(false);
  });

  it("vale também para emitente com CPF", () => {
    const xml = nfeOf(`<CPF>${CPF}</CPF>`, "2026-10-15");
    expect(isReached(xml, [inMonths(10, 10, CPF)])).toBe(true);
    expect(isReached(xml, [inMonths(10)])).toBe(false);
  });

  it("na NFS-e, conta a competência, e não a emissão", () => {
    const xml = buildNfse({
      simplesOption: null,
      competence: "2026-10-31",
      issuedAt: "2026-11-05T10:00:00-04:00",
    });
    expect(isReached(xml, [inMonths(10)])).toBe(true);
    expect(isReached(xml, [inMonths(11)])).toBe(false);
  });

  it("nota que não é atingida sai idêntica", () => {
    const xml = nfeOfCnpj("2026-10-15", OTHER_CNPJ);
    expect(serialize(auditXml(xml, { confirmations: [inMonths(1, 12)] }))).toBe(
      serialize(auditXml(xml)),
    );
  });
});

describe("alcance por nota", () => {
  const xml = buildNfse({ declared: false, calculated: false, serviceCode: "150101" });
  const answer: ContextConfirmation = {
    question: "specificRegime",
    answer: "none",
    scope: { noteIds: ["a.xml", "b.xml"] },
  };

  it("atinge só as notas marcadas", () => {
    const errors = (noteId?: string) =>
      auditXml(xml, { confirmations: [answer], ...(noteId ? { noteId } : {}) }).summary.errorCount;
    expect([errors("a.xml"), errors("b.xml"), errors("c.xml"), errors()]).toEqual([1, 1, 0, 0]);
  });

  it("a nota desmarcada volta ao resultado original", () => {
    const unmarked: ContextConfirmation = { ...answer, scope: { noteIds: ["b.xml"] } };
    const options = { confirmations: [unmarked], noteId: "a.xml" };
    expect(serialize(auditXml(xml, options))).toBe(serialize(auditXml(xml)));
  });

  it("o regime vale por nota só quando ela não traz CNPJ nem CPF válido", () => {
    const perNote = [regular({ noteIds: ["a.xml"] })];
    expect(isReached(nfeOf("", "2026-10-15"), perNote, "a.xml")).toBe(true);
    expect(isReached(nfeOf("<CNPJ>123</CNPJ>", "2026-10-15"), perNote, "a.xml")).toBe(true);
    expect(isReached(nfeOf("", "2026-10-15"), perNote, "b.xml")).toBe(false);
    expect(isReached(nfeOfCnpj("2026-10-15"), perNote, "a.xml")).toBe(false);
  });

  it("o resultado diz se a resposta foi dada para o emitente ou para a nota", () => {
    const [byIssuer] = auditXml(nfeOfCnpj("2026-10-15"), {
      confirmations: [inMonths(10)],
    }).confirmations!;
    expect(byIssuer).toEqual({
      question: "issuerRegime",
      answer: "regular",
      reach: "issuerPeriod",
      effect: "applied",
    });
    const [byNote] = auditXml(nfeOf("", "2026-10-15"), {
      confirmations: [regular({ noteIds: ["a.xml"] })],
      noteId: "a.xml",
    }).confirmations!;
    expect(byNote?.reach).toBe("note");
  });
});

describe("respostas que não contam", () => {
  const xml = nfeOfCnpj("2026-10-15");
  const original = serialize(auditXml(xml));

  it("Não sei é o mesmo que não responder", () => {
    const unknown = { ...inMonths(10), answer: "unknown" } as ContextConfirmation;
    expect(serialize(auditXml(xml, { confirmations: [unknown] }))).toBe(original);
    expect(serialize(auditXml(xml, { confirmations: [] }))).toBe(original);
  });

  it("duas respostas diferentes para a mesma nota não dizem qual vale", () => {
    const mei = { ...inMonths(9, 10), answer: "mei" } as ContextConfirmation;
    expect(serialize(auditXml(xml, { confirmations: [inMonths(10), mei] }))).toBe(original);
    // Fora do mês em que as duas se sobrepõem, cada uma vale.
    expect(isReached(nfeOfCnpj("2026-09-15"), [inMonths(10), mei])).toBe(true);
    expect(isReached(xml, [inMonths(10), inMonths(10, 12)])).toBe(true);
  });
});

describe("conflito não muda o resultado da nota", () => {
  /** Nota com erro de valor, que soma no impacto, e PIS e COFINS retidos. */
  const WRONG: NfseOptions = {
    cbs: { value: "20.00" },
    uf: { value: "5.00" },
    pisCofins:
      "<CST>01</CST><vPis>16.50</vPis><vCofins>76.00</vCofins><tpRetPisCofins>1</tpRetPisCofins>",
  };

  it("o impacto, os erros e a situação são os mesmos; só entram os avisos", () => {
    const xml = buildNfse(WRONG);
    const base = auditXml(xml);
    const result = auditXml(xml, {
      noteId: "a.xml",
      confirmations: [
        { ...inMonths(12), answer: "mei" } as ContextConfirmation,
        { question: "pisCofins", answer: "none", scope: { noteIds: ["a.xml"] } },
      ],
    });
    expect(result.confirmations?.map(({ effect }) => effect)).toEqual(["conflict", "conflict"]);
    expect(result.findings).toEqual(base.findings);
    expect(sumItemTaxDifferences(base.findings).cbsDifferenceCents).not.toBe(0n);

    const toInvoice = (audited: AuditResult) => createInvoiceReportFromAudit("a", "a", audited);
    const [before, after] = [toInvoice(base), toInvoice(result)];
    expect(after.warningNoticesCount).toBe((before.warningNoticesCount ?? 0) + 2);
    for (const key of [
      "status",
      "ibsDifferenceCents",
      "ibsAbsoluteDifferenceCents",
      "cbsDifferenceCents",
      "cbsAbsoluteDifferenceCents",
      "findingsCount",
    ] as const) {
      expect(after[key], key).toEqual(before[key]);
    }
  });
});

describe("trava: confirmação nunca apaga erro", () => {
  const directory = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../../fixtures",
  );
  const fixtures = fs
    .readdirSync(directory)
    .filter((name) => name.endsWith(".xml"))
    .map((name) => [name, fs.readFileSync(path.join(directory, name), "utf8")] as const);
  const listErrors = ({ findings }: AuditResult) =>
    findings.filter(({ severity }) => severity === "error").map((error) => serialize(error));

  let checked = 0;

  // Um teste por fixture: juntas, elas passam do limite de tempo de um teste no CI.
  describe("todo erro das fixtures continua em todas as combinações de respostas", () => {
    it.each(fixtures)("%s", (_name, xml) => {
      let audit: ReturnType<typeof prepareAudit>;
      try {
        audit = prepareAudit(xml);
      } catch (error) {
        // Arquivo recusado na leitura não é auditado.
        expect(error).toBeInstanceOf(CoreError);
        return;
      }
      const errors = listErrors(audit());
      for (const answers of COMBINATIONS) {
        const kept = new Set(listErrors(audit(answers)));
        const lost = errors.filter((error) => !kept.has(error));
        if (lost.length > 0) {
          expect.fail(`${JSON.stringify(answers)}: ${lost.join("\n")}`);
        }
        checked += errors.length;
      }
    });

    it("são 360 combinações, em fixtures com erros", () => {
      expect(COMBINATIONS).toHaveLength(6 * 5 * 3 * 4);
      expect(checked).toBeGreaterThan(10_000);
    });
  });

  it("se um erro sumisse, valeria a conferência sem contexto", () => {
    const base = auditWithAnswers(buildNfse({ cbs: { value: "20.00" } }));
    const confirmed: AuditResult = {
      ...base,
      confirmations: [
        { question: "pisCofins", answer: "none", reach: "note", effect: "applied" },
      ],
    };
    expect(keepErrors(base, confirmed)).toBe(confirmed);
    const [error] = base.findings;
    for (const findings of [
      [],
      [{ ...error!, severity: "warning" as const }],
      [{ ...error!, differenceCents: 0 }],
      [{ ...error!, message: "outra" }],
    ]) {
      const result = keepErrors(base, { ...confirmed, findings });
      expect(result.findings).toBe(base.findings);
      expect(result.confirmations).toEqual([
        { question: "pisCofins", answer: "none", reach: "note", effect: "no_effect" },
      ]);
    }
    // O mesmo erro duas vezes precisa continuar duas vezes.
    const twice = { ...base, findings: [error!, error!] };
    expect(keepErrors(twice, confirmed).findings).toBe(twice.findings);
  });

  it("sem confirmação, o resultado e os relatórios das fixtures são idênticos", () => {
    const toReports = (options: Parameters<typeof auditXml>[1]) =>
      fixtures.flatMap(([name, xml]) => {
        try {
          return [createInvoiceReportFromAudit(name, name, auditXml(xml, options))];
        } catch {
          return [];
        }
      });
    const [before, after] = [
      buildBatchReport(toReports({})),
      buildBatchReport(toReports({ confirmations: [], noteId: "a.xml" })),
    ];
    expect(formatReportAsJson(after)).toBe(formatReportAsJson(before));
    expect(formatReportAsCsv(after)).toBe(formatReportAsCsv(before));
  });
});
