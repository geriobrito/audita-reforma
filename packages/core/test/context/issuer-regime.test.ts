import { describe, expect, it } from "vitest";
import { CONTEXT_QUESTIONS } from "../../src/index.js";
import type { AuditResult, NoteAnswers } from "../../src/index.js";
import { getRuleEntryId } from "../../src/rules/registry/create.js";
import { buildNfe } from "../nfe-builder.js";
import { buildNfse } from "../nfse-builder.js";
import type { NfseOptions } from "../nfse-builder.js";
import { nfeWithoutGroup } from "../registry/scenario-parts.js";
import { auditWithAnswers, withoutConfirmations } from "../support/context.js";

type Regime = NonNullable<NoteAnswers["issuerRegime"]>;
const REGIMES = CONTEXT_QUESTIONS.issuerRegime.answers
  .map(({ id }) => id)
  .filter((id) => id !== "unknown");
const SIMPLES = ["simplesInDas", "simplesRegularOption", "simplesAboveSublimit"] as const;

const CNPJ = "<CNPJ>00000000000191</CNPJ>";
const CPF = "<CPF>00000000191</CPF>";

/** O que a CR001 disse da falta do grupo: "erro", o id do aviso ou "dispensado". */
function describeOutcome({ findings, notices }: AuditResult): string {
  const [finding] = findings;
  if (finding !== undefined) {
    return `${finding.severity} ${getRuleEntryId(finding)}`;
  }
  return notices.map(getRuleEntryId).join(", ") || "dispensado";
}

const auditMissing = (
  emit: string,
  date: string | null,
  issuerRegime?: Regime,
  options: Parameters<typeof nfeWithoutGroup>[0] = {},
) =>
  auditWithAnswers(
    nfeWithoutGroup({ ...options, emit })(date),
    issuerRegime === undefined ? {} : { issuerRegime },
  );

describe("NF-e sem CRT válido: a falta do grupo segue o regime confirmado", () => {
  const ERROR = "error CR001.missingIbsCbs";
  const SIMPLES_ERROR = "error CR001.missingIbsCbsSimples";
  const WAIVED = "dispensado";

  describe.each(["", "<CRT>9</CRT>"])("CRT %j", (crt) => {
    it.each<readonly [Regime, Readonly<Record<string, string>>]>([
      [
        "regular",
        {
          "2025-12-31": WAIVED,
          "2026-08-02": "CR001.divergentObligationStart",
          "2026-08-03": ERROR,
          "2026-12-31": ERROR,
          "2027-01-01": ERROR,
          "2027-03-01": ERROR,
        },
      ],
      [
        "simplesInDas",
        { "2026-08-03": WAIVED, "2027-02-28": WAIVED, "2027-03-01": SIMPLES_ERROR },
      ],
      [
        "simplesAboveSublimit",
        { "2026-08-03": WAIVED, "2027-02-28": WAIVED, "2027-03-01": SIMPLES_ERROR },
      ],
      [
        "simplesRegularOption",
        {
          "2026-12-31": WAIVED,
          "2027-01-01": "CR001.hybridPostponed",
          "2027-02-28": "CR001.hybridPostponed",
          "2027-03-01": SIMPLES_ERROR,
        },
      ],
      ["mei", { "2026-08-03": WAIVED, "2027-01-01": WAIVED, "2027-03-01": WAIVED }],
    ])("%s", (regime, expected) => {
      for (const [date, outcome] of Object.entries(expected)) {
        const base = auditMissing(CNPJ + crt, date);
        const result = auditMissing(CNPJ + crt, date, regime);
        expect(describeOutcome(result), date).toBe(outcome);
        const isDoubt = describeOutcome(base) === "CR001.unusableTags";
        expect(isDoubt, date).toBe(date >= "2026-01-01");
        expect(result.confirmations?.[0]?.effect, date).toBe(isDoubt ? "applied" : "no_effect");
      }
    });
  });

  it("a nota conferida pela resposta é igual à que declara o CRT, salvo o texto da confirmação", () => {
    for (const [regime, crt] of [
      ["regular", "<CRT>3</CRT>"],
      ["simplesInDas", "<CRT>1</CRT>"],
      ["simplesAboveSublimit", "<CRT>2</CRT>"],
      ["simplesRegularOption", "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>"],
    ] as const) {
      const [declared] = auditMissing(CNPJ + crt, "2027-03-01").findings;
      const [confirmed] = auditMissing(CNPJ, "2027-03-01", regime).findings;
      const { label } = CONTEXT_QUESTIONS.issuerRegime.answers.find(({ id }) => id === regime)!;
      expect(confirmed).toEqual({
        ...declared,
        message: `${declared!.message} Conferido com base na sua confirmação: "${label}".`,
        confirmedBy: ["issuerRegime"],
      });
    }
  });

  it("em janeiro e fevereiro de 2027, o aviso cita a confirmação, e não a nota", () => {
    const { notices } = auditMissing(CNPJ, "2027-01-15", "simplesRegularOption");
    expect(notices[0]?.message).toContain(
      'você confirmou "Simples Nacional, com IBS e CBS no regime regular", e o adiamento',
    );
    expect(notices[0]?.message).not.toContain("a nota declara");
    expect(notices[0]).not.toHaveProperty("confirmedBy");
  });

  it("com CPF, vale também a regra da pessoa física", () => {
    expect(describeOutcome(auditMissing(CPF, "2026-12-31", "regular"))).toBe(
      "CR001.individualBeforeStart",
    );
    expect(describeOutcome(auditMissing(CPF, "2027-01-01", "regular"))).toBe(
      "CR001.individualIssuer",
    );
  });

  it("só serve quando o CRT é o único dado que falta", () => {
    for (const regime of REGIMES) {
      for (const [date, ide] of [
        [null, "<finNFe>1</finNFe>"],
        ["2027-03-01", ""],
        ["2027-03-01", "<finNFe>5</finNFe><tpNFCredito>99</tpNFCredito>"],
      ] as const) {
        const result = auditMissing(CNPJ, date, regime, { ide });
        expect(describeOutcome(result)).toContain("CR001.unusableTags");
        expect(result.confirmations?.[0]?.effect).toBe("no_effect");
      }
    }
  });

  it("tpRegimeIBSCBS da nota que não combina com a resposta mantém a dúvida", () => {
    const accepted: Readonly<Record<string, readonly Regime[]>> = {
      "1": ["simplesRegularOption", "simplesAboveSublimit"],
      "2": ["regular"],
      "3": ["regular"],
      "4": ["regular"],
    };
    for (const [type, answers] of Object.entries(accepted)) {
      const emit = `${CNPJ}<tpRegimeIBSCBS>${type}</tpRegimeIBSCBS>`;
      const applied = REGIMES.filter(
        (regime) =>
          auditMissing(emit, "2027-03-01", regime).confirmations?.[0]?.effect === "applied",
      );
      expect(applied, type).toEqual(answers.length === 1 ? answers : [...answers]);
    }
  });

  it("grupo informado na nota não muda: a resposta só trata da falta dele", () => {
    const xml = buildNfe({
      cst: "000",
      cClassTrib: "000001",
      issuedAt: "2027-03-10T12:00:00-03:00",
      emit: CNPJ,
    });
    const result = auditWithAnswers(xml, { issuerRegime: "regular" });
    expect(withoutConfirmations(result)).toEqual(auditWithAnswers(xml));
  });
});

describe("regime declarado na nota: o XML prevalece, e o conflito é aviso", () => {
  const EVERY = REGIMES;
  const without = (...kept: readonly Regime[]) => EVERY.filter((id) => !kept.includes(id));

  it.each<readonly [string, string, readonly Regime[], readonly Regime[]]>([
    // CRT, tpRegimeIBSCBS, conflitos até 31/12/2026 e desde 01/01/2027
    ["1", "", without("simplesInDas", "simplesRegularOption"), without("simplesInDas")],
    [
      "2",
      "",
      without("simplesAboveSublimit", "simplesRegularOption"),
      without("simplesAboveSublimit"),
    ],
    ["1", "1", ["regular", "simplesInDas", "mei"], ["regular", "simplesInDas", "mei"]],
    ["2", "1", ["regular", "simplesInDas", "mei"], ["regular", "simplesInDas", "mei"]],
    ["3", "", without("regular"), without("regular")],
    ["3", "2", ["mei"], ["mei"]],
    ["3", "3", ["mei"], ["mei"]],
    ["3", "4", ["mei"], ["mei"]],
    ["4", "", without("mei"), without("mei")],
    // CRT e tpRegimeIBSCBS que não combinam já têm aviso próprio.
    ["1", "3", [], []],
    ["3", "1", [], []],
    ["9", "", [], []],
  ])("NF-e com CRT %s e tpRegimeIBSCBS %j", (crt, type, until2026, since2027) => {
    const emit = `${CNPJ}<CRT>${crt}</CRT>${type && `<tpRegimeIBSCBS>${type}</tpRegimeIBSCBS>`}`;
    for (const [date, expected] of [
      ["2026-12-31", until2026],
      ["2027-01-01", since2027],
    ] as const) {
      const xml = buildNfe({
        cst: "000",
        cClassTrib: "000001",
        issuedAt: `${date}T12:00:00-03:00`,
        emit,
      });
      const base = auditWithAnswers(xml);
      const conflicting = EVERY.filter((issuerRegime) => {
        const result = auditWithAnswers(xml, { issuerRegime });
        const added = result.notices.slice(base.notices.length);
        expect(result.findings).toEqual(base.findings);
        expect(result.notices.slice(0, base.notices.length)).toEqual(base.notices);
        expect(added.length).toBe(result.confirmations?.[0]?.effect === "conflict" ? 1 : 0);
        return added.length === 1;
      });
      expect(conflicting, date).toEqual([...expected]);
    }
  });

  it.each<readonly [NfseOptions, readonly Regime[]]>([
    [{ simplesOption: "1" }, [...SIMPLES, "mei"]],
    [{ simplesOption: "2" }, ["regular", ...SIMPLES]],
    [{ simplesOption: "3" }, ["regular", "mei"]],
    [{ simplesOption: null, statusCode: "107" }, ["regular", ...SIMPLES]],
    [{ simplesOption: null }, []],
    [{ simplesOption: "9" }, []],
  ])("NFS-e com %j", (options, expected) => {
    const xml = buildNfse(options);
    const conflicting = EVERY.filter(
      (issuerRegime) =>
        auditWithAnswers(xml, { issuerRegime }).confirmations?.[0]?.effect === "conflict",
    );
    expect(conflicting).toEqual([...expected]);
  });

  it("diz o que a nota declara, o que foi confirmado e quem prevalece", () => {
    const nfe = auditMissing(`${CNPJ}<CRT>3</CRT>`, "2026-12-15", "mei").notices.at(-1);
    expect(nfe).toMatchObject({
      kind: "warning",
      group: "CRT",
      message:
        'A nota declara regime regular (CRT 3), mas você confirmou "MEI" para este emitente. A conferência seguiu a nota. Verifique qual está certo.',
    });
    const nfse = auditWithAnswers(buildNfse(), { issuerRegime: "mei" }).notices.at(-1);
    expect(nfse).toMatchObject({
      kind: "warning",
      group: "opSimpNac",
      message:
        'A nota declara não optante pelo Simples Nacional (opSimpNac 1), mas você confirmou "MEI" para este emitente (Anexo I da NFS-e, campos opSimpNac e cStat). A conferência seguiu a nota. Verifique qual está certo.',
    });
  });
});

describe("NFS-e sem opSimpNac válido", () => {
  /** Nota com erro na alíquota, no valor, no total e na base. */
  const WRONG: NfseOptions = {
    cbs: { rate: "5.00", value: "9.99" },
    ibsTotal: "5.00",
    base: "500.00",
  };

  it.each([null, "9"])("opSimpNac %j: o regime regular confirmado libera a nota inteira", (option) => {
    const xml = buildNfse({ ...WRONG, simplesOption: option });
    expect(auditWithAnswers(xml).summary).toMatchObject({ checkedItems: 0, findingsCount: 0 });

    const result = auditWithAnswers(xml, { issuerRegime: "regular" });
    const declared = auditWithAnswers(buildNfse(WRONG));
    const suffix =
      ' Conferido com base na sua confirmação: "Regime regular (fora do Simples Nacional)".';
    expect(declared.findings.length).toBeGreaterThan(3);
    expect(result.findings).toEqual(
      declared.findings.map((finding) => ({
        ...finding,
        message: finding.message + suffix,
        confirmedBy: ["issuerRegime"],
      })),
    );
    expect(result.taxes).toEqual(declared.taxes);
    expect(result.summary).toEqual(declared.summary);
  });

  it("o aviso da nota liberada cita a confirmação; o não conferido, não", () => {
    const xml = buildNfse({ simplesOption: null, cst: "410", cClassTrib: "410001", iss: null });
    const { notices } = auditWithAnswers(xml, { issuerRegime: "regular" });
    const kinds = new Set(notices.map(({ kind }) => kind));
    expect(kinds).toContain("warning");
    for (const { kind, message, confirmedBy } of notices) {
      expect(confirmedBy).toEqual(kind === "warning" ? ["issuerRegime"] : undefined);
      expect(message.includes("Conferido com base")).toBe(kind === "warning");
    }
  });

  it.each([...SIMPLES, "mei"] as const)("%s não muda nada", (issuerRegime) => {
    const xml = buildNfse({ ...WRONG, simplesOption: null });
    const { confirmations, ...result } = auditWithAnswers(xml, { issuerRegime });
    expect(result).toEqual(auditWithAnswers(xml));
    expect(confirmations?.[0]?.effect).toBe("no_effect");
  });

  it("os outros motivos para não conferir a nota continuam", () => {
    for (const options of [
      { competence: "2027-01-01" },
      { competence: null },
      { version: "1.00" },
      { emissionType: "2" },
      { statusCode: "102" },
      { issuerRole: "2" },
      { purpose: "1" },
      { serviceCode: "990301" },
      { cst: "011", cClassTrib: "011001" },
    ] satisfies NfseOptions[]) {
      const xml = buildNfse({ ...WRONG, ...options, simplesOption: null });
      const base = auditWithAnswers(xml);
      const result = auditWithAnswers(xml, { issuerRegime: "regular" });
      expect(result.findings).toEqual([]);
      expect(result.summary.checkedItems).toBe(0);
      expect(result.notices).toEqual(
        base.notices.filter((notice) => getRuleEntryId(notice) !== "NFSE.invalidRegime"),
      );
      expect(result.notices).toHaveLength(base.notices.length - 1);
      expect(result.notices.length).toBeGreaterThan(0);
    }
  });
});
