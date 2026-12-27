import { describe, expect, it } from "vitest";
import { listContextQuestions } from "../../src/index.js";
import type { NoteAnswers } from "../../src/index.js";
import { getRuleEntryId } from "../../src/rules/registry/create.js";
import { buildNfse } from "../nfse-builder.js";
import type { NfseOptions } from "../nfse-builder.js";
import { auditWithAnswers } from "../support/context.js";

/** Conteúdo de piscofins; valor ausente fica sem a tag. */
const group = (cst: string | null, values: readonly (string | null)[], retention: string | null) =>
  [
    ["CST", cst],
    ["vPis", values[0]],
    ["vCofins", values[1]],
    ["tpRetPisCofins", retention],
  ]
    .filter(([, value]) => (value ?? null) !== null)
    .map(([tag, value]) => `<${tag}>${value}</${tag}>`)
    .join("");

const BOTH = ["16.50", "76.00"];
const ONLY_PIS = ["16.50", null];
const ONLY_COFINS = [null, "76.00"];
const NONE = [null, null];
const ZERO = ["0.00", "0.00"];
/** Base sem excluir PIS e COFINS (1.000,00 menos o ISS de 50,00) e com os R$ 92,50 excluídos. */
const FULL = 95_000;
const REDUCED = 85_750;

type Outcome = number | "conflito" | "continua";

const audit = (pisCofins: string | null, answers: NoteAnswers, extra: NfseOptions = {}) =>
  // Base errada de propósito: conferida, ela gera achado com a base esperada.
  auditWithAnswers(buildNfse({ pisCofins, base: "123.00", ...extra }), answers);

function describeOutcome(pisCofins: string | null, answer: NoteAnswers["pisCofins"]): Outcome {
  const { findings, notices, confirmations } = audit(pisCofins, answer ? { pisCofins: answer } : {});
  const base = findings.find((finding) => getRuleEntryId(finding) === "CR108.vBC");
  const ids = notices.map(getRuleEntryId);
  if (base?.expectedCents !== undefined) {
    expect(ids).not.toContain("NFSE.pisCofins");
    expect(confirmations?.[0]?.effect).toBe("applied");
    expect(base.confirmedBy).toEqual(["pisCofins"]);
    return base.expectedCents;
  }
  // Com conflito ou sem efeito, a base segue não conferida.
  expect(ids).toContain("NFSE.pisCofins");
  return ids.includes("NFSE.pisCofinsConflict") ? "conflito" : "continua";
}

const UNDEFINED_CSTS = [null, "00", "05", "49", "50", "99", "XX"];
const TAXED_CSTS = ["01", "02", "03"];
const EXEMPT_CSTS = ["04", "06", "07", "08", "09"];
/** Retenção informada, sem dizer se há e inválida. */
const RETENTIONS = ["1", "3", "4", "5", "6", "7", "9", null, "X"];

describe("matriz do PIS e da COFINS", () => {
  const ROWS: readonly (readonly [string, readonly (string | null)[], Outcome, Outcome])[] = [
    ["grupo ausente", [null], FULL, "continua"],
    [
      "CST indefinido, sem valores",
      UNDEFINED_CSTS.flatMap((cst) => [group(cst, NONE, "0"), group(cst, ZERO, null)]),
      FULL,
      "continua",
    ],
    [
      "CST indefinido, com um só dos valores",
      UNDEFINED_CSTS.flatMap((cst) => [group(cst, ONLY_PIS, "0"), group(cst, ONLY_COFINS, "1")]),
      "conflito",
      "continua",
    ],
    [
      "CST indefinido, com os dois valores",
      UNDEFINED_CSTS.flatMap((cst) => [group(cst, BOTH, "0"), group(cst, BOTH, "1")]),
      "conflito",
      REDUCED,
    ],
    [
      "CST tributável com os dois valores, com retenção ou sem dizer",
      TAXED_CSTS.flatMap((cst) => RETENTIONS.map((retention) => group(cst, BOTH, retention))),
      "conflito",
      REDUCED,
    ],
    [
      "CST tributável sem um dos valores ou sem os dois",
      TAXED_CSTS.flatMap((cst) =>
        [ONLY_PIS, ONLY_COFINS, NONE, ZERO].flatMap((values) => [
          group(cst, values, "0"),
          group(cst, values, "1"),
        ]),
      ),
      "conflito",
      "continua",
    ],
    [
      "CST sem débito, com valores",
      EXEMPT_CSTS.flatMap((cst) => [group(cst, BOTH, "0"), group(cst, ONLY_PIS, "1")]),
      "conflito",
      "conflito",
    ],
  ];

  it.each(ROWS)("%s", (_name, contents, none, asDeclared) => {
    for (const content of contents) {
      const label = String(content);
      expect(describeOutcome(content, undefined), label).toBe("continua");
      expect(describeOutcome(content, "none"), label).toBe(none);
      expect(describeOutcome(content, "asDeclared"), label).toBe(asDeclared);
      expect(describeOutcome(content, "notInNote"), label).toBe("continua");
    }
  });

  it("base certa com a confirmação sai sem achado nem aviso", () => {
    const result = auditWithAnswers(buildNfse({ pisCofins: group("01", BOTH, "1") }), {
      pisCofins: "asDeclared",
    });
    expect(result.findings).toEqual([]);
    expect(result.notices).toEqual([]);
    expect(result.confirmations).toMatchObject([{ question: "pisCofins", effect: "applied" }]);
  });

  it("base negativa com a confirmação é aviso que a cita", () => {
    const { notices } = auditWithAnswers(
      buildNfse({ pisCofins: group("99", BOTH, "0"), unconditionalDiscount: "900.00" }),
      { pisCofins: "asDeclared" },
    );
    expect(notices.map(getRuleEntryId)).toEqual(["NFSE.negativeBase"]);
    expect(notices[0]).toMatchObject({ kind: "warning", confirmedBy: ["pisCofins"] });
    expect(notices[0]?.message).toMatch(/Conferido com base na sua confirmação: "Os valores/);
  });
});

describe("notas que a resposta não alcança", () => {
  it.each<readonly [string, NfseOptions]>([
    ["base já conferida pela nota", {}],
    ["CST sem débito e sem valores", { pisCofins: group("06", NONE, "0") }],
    ["ISS ausente", { iss: null, pisCofins: null }],
    [
      "ajuste da base",
      { pisCofins: null, extra: { adjustment: "<vDedRed><vDR>10.00</vDR></vDedRed>" } },
    ],
  ])("%s", (_name, options) => {
    const xml = buildNfse({ base: "123.00", ...options });
    const base = auditWithAnswers(xml);
    expect(listContextQuestions(base).map(({ question }) => question)).toEqual(["issuerRegime"]);
    for (const pisCofins of ["none", "asDeclared", "notInNote"] as const) {
      const { confirmations, ...result } = auditWithAnswers(xml, { pisCofins });
      expect(result).toEqual(base);
      expect(confirmations?.[0]?.effect).toBe("no_effect");
    }
  });
});

describe("texto do conflito", () => {
  const OUTCOME = "A base continua não conferida. Verifique qual está certo.";
  it.each<readonly [string, string, "none" | "asDeclared", string]>([
    [
      "CST indefinido",
      group("99", BOTH, "0"),
      "none",
      "A nota informa PIS de R$ 16,50 e COFINS de R$ 76,00, mas você confirmou",
    ],
    [
      "CST tributável",
      group("01", NONE, "0"),
      "none",
      "A nota informa o CST 01 de PIS e COFINS, de operação tributável, mas você confirmou",
    ],
    [
      "CST sem débito",
      group("06", BOTH, "0"),
      "asDeclared",
      "A nota informa o CST 06 de PIS e COFINS, que não gera débito, e PIS de R$ 16,50 e COFINS de R$ 76,00, mas você confirmou",
    ],
  ])("%s", (_name, content, answer, start) => {
    const notice = audit(content, { pisCofins: answer }).notices.find(
      (item) => getRuleEntryId(item) === "NFSE.pisCofinsConflict",
    );
    const message = notice?.message.replaceAll("\u00a0", " ") ?? "";
    expect(message.startsWith(start), message).toBe(true);
    expect(message.endsWith(OUTCOME), message).toBe(true);
    expect(notice?.kind).toBe("warning");
  });
});
