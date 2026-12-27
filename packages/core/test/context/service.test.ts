import { describe, expect, it } from "vitest";
import { formatLegalBasisSummary, listContextQuestions } from "../../src/index.js";
import type { NoteAnswers } from "../../src/index.js";
import { getRuleEntryId } from "../../src/rules/registry/create.js";
import { buildNfse } from "../nfse-builder.js";
import type { NfseOptions } from "../nfse-builder.js";
import { auditWithAnswers } from "../support/context.js";

const MISSING: NfseOptions = { declared: false, calculated: false };
const audit = (options: NfseOptions, answers: NoteAnswers = {}) =>
  auditWithAnswers(buildNfse({ ...MISSING, ...options }), answers);
/** Id do achado ou do aviso sobre a falta do destaque. */
const outcome = (options: NfseOptions, answers: NoteAnswers = {}) => {
  const { findings, notices } = audit(options, answers);
  return [...findings, ...notices].map(getRuleEntryId).join(", ");
};
const listOpen = (options: NfseOptions, answers: NoteAnswers = {}) =>
  listContextQuestions(audit(options, answers))
    .filter(({ isHighlighted }) => isHighlighted)
    .map(({ question }) => question);

const ERROR = "CR101.missingIbsCbs";
const DERE = "NFSE.specificRegime";
const PLATFORM = "NFSE.digitalPlatform";
const EARLY = "NFSE.beforeMandatoryDate";

describe("DeRE: véspera e dia de 01/10/2026 e de 14/12/2026", () => {
  describe.each(["150101", "042201", "042301", "050901", "190101", "250301"])(
    "serviço %s",
    (serviceCode) => {
      it.each<readonly [NoteAnswers["specificRegime"], readonly string[]]>([
        // 30/09, 01/10, 13/12, 14/12 e 31/12/2026
        [undefined, [EARLY, DERE, DERE, DERE, DERE]],
        ["none", [EARLY, ERROR, ERROR, ERROR, ERROR]],
        ["intermediationOnly", [EARLY, DERE, DERE, ERROR, ERROR]],
        ["bankingCorrespondent", [EARLY, DERE, DERE, ERROR, ERROR]],
        ["dere", [EARLY, DERE, DERE, DERE, DERE]],
      ])("%s", (specificRegime, expected) => {
        const answers = specificRegime === undefined ? {} : { specificRegime };
        const dates = ["2026-09-30", "2026-10-01", "2026-12-13", "2026-12-14", "2026-12-31"];
        expect(dates.map((competence) => outcome({ serviceCode, competence }, answers))).toEqual(
          expected,
        );
      });
    },
  );

  it("nos casos do art. 26 do Ato Conjunto nº 12/2026, a data e a base legal são as dele", () => {
    const [listed] = audit(
      { serviceCode: "150101" },
      { specificRegime: "bankingCorrespondent" },
    ).findings;
    expect(listed?.message).toContain("é obrigatória desde 14/12/2026, pela data de competência");
    expect(listed?.message).not.toContain("01/10/2026");
    expect(formatLegalBasisSummary(listed!.legalBasis)).toContain("nº 12/2026, art. 26, I e II");
    expect(listed?.message).toMatch(
      / Conferido com base na sua confirmação: "É atendimento prestado como correspondente registrado no Banco Central"\.$/,
    );

    const [other] = audit({ serviceCode: "150101" }, { specificRegime: "none" }).findings;
    expect(other?.message).toContain("é obrigatório desde 01/10/2026");
    expect(formatLegalBasisSummary(other!.legalBasis)).not.toContain("art. 26, I e II");
  });
});

describe("plataforma digital", () => {
  it.each<readonly [string, NfseOptions]>([
    ["item 10", { serviceCode: "100901" }],
    ["intermediário na nota", { intermediary: true }],
  ])("%s: véspera e dia de 01/10/2026", (_name, options) => {
    const dates = ["2026-09-30", "2026-10-01", "2026-12-31"];
    const at = (answers: NoteAnswers) =>
      dates.map((competence) => outcome({ ...options, competence }, answers));
    expect(at({})).toEqual([EARLY, PLATFORM, PLATFORM]);
    expect(at({ digitalPlatform: "none" })).toEqual([EARLY, ERROR, ERROR]);
    expect(at({ digitalPlatform: "present" })).toEqual([EARLY, PLATFORM, PLATFORM]);
  });
});

describe("mais de uma dúvida na mesma nota: todas precisam de resposta", () => {
  it("serviço bancário com intermediário: a da DeRE e, depois, a da plataforma", () => {
    const options = { serviceCode: "150101", intermediary: true };
    expect(outcome(options)).toBe(DERE);
    expect(listOpen(options)).toEqual(["specificRegime"]);
    // A resposta sobre a plataforma não vale antes da primeira dúvida.
    expect(outcome(options, { digitalPlatform: "none" })).toBe(DERE);
    expect(outcome(options, { specificRegime: "none" })).toBe(PLATFORM);
    expect(listOpen(options, { specificRegime: "none" })).toEqual(["digitalPlatform"]);

    const { findings } = audit(options, { specificRegime: "none", digitalPlatform: "none" });
    expect(findings[0]?.confirmedBy).toEqual(["specificRegime", "digitalPlatform"]);
    expect(findings[0]?.message).toContain(
      'Conferido com base nas suas confirmações: "Não. O serviço não é de nenhum desses regimes"; "Não houve plataforma digital".',
    );
  });

  // LC 116/2003: câmbio, seguros e previdência; títulos; leasing e factoring; bolsas de mercadorias.
  it.each(["100101", "100201", "100401", "100501"])(
    "intermediação %s sem plataforma ainda pode ser de regime da DeRE",
    (serviceCode) => {
      const none = { digitalPlatform: "none" } as const;
      expect(outcome({ serviceCode })).toBe(PLATFORM);
      expect(outcome({ serviceCode }, none)).toBe(DERE);
      expect(listOpen({ serviceCode }, none)).toEqual(["specificRegime"]);
      expect(outcome({ serviceCode }, { ...none, specificRegime: "none" })).toBe(ERROR);
      const listed = { ...none, specificRegime: "intermediationOnly" } as const;
      expect(outcome({ serviceCode, competence: "2026-12-13" }, listed)).toBe(DERE);
      expect(outcome({ serviceCode, competence: "2026-12-14" }, listed)).toBe(ERROR);
    },
  );

  it("sem CRT, sem DeRE e sem plataforma: o achado cita as três confirmações", () => {
    const { findings } = audit(
      { serviceCode: "150101", intermediary: true, simplesOption: null },
      { issuerRegime: "regular", specificRegime: "none", digitalPlatform: "none" },
    );
    expect(findings.map(({ confirmedBy }) => confirmedBy)).toEqual([
      ["issuerRegime", "specificRegime", "digitalPlatform"],
    ]);
  });
});

describe("dúvidas que nenhuma resposta resolve", () => {
  const ANSWERS = { specificRegime: "none", digitalPlatform: "none" } as const;

  it("emitente com CPF continua não conferido, e a pergunta nem é oferecida", () => {
    const toCpf = (options: NfseOptions) =>
      buildNfse({ ...MISSING, ...options }).replace(
        "<emit><CNPJ>00000000000191</CNPJ>",
        "<emit><CPF>00000000191</CPF>",
      );
    for (const options of [{ serviceCode: "150101" }, { intermediary: true }]) {
      const { findings, notices } = auditWithAnswers(toCpf(options), ANSWERS);
      expect(findings).toEqual([]);
      expect(notices.map(getRuleEntryId)).toEqual(["NFSE.individualIssuer"]);
      expect(listContextQuestions(auditWithAnswers(toCpf(options)))).toEqual([
        { question: "issuerRegime", isHighlighted: false },
      ]);
    }
  });

  it.each<readonly [string, NfseOptions]>([
    ["NFSE.testEnvironment", { serviceCode: "150101", environment: "2" }],
    ["NFSE.invalidServiceCode", { serviceCode: "1501", intermediary: true }],
    ["NFSE.laterService", { serviceCode: "010301", intermediary: true }],
  ])("%s", (id, options) => {
    expect(outcome(options, ANSWERS)).toBe(id);
    expect(audit(options, ANSWERS).confirmations?.map(({ effect }) => effect)).toEqual([
      "no_effect",
      "no_effect",
    ]);
  });
});
