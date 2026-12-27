import type { ClassTribEntry, CstEntry } from "@audita-reforma/dados";

/** O que a calculadora faz com o código. */
export type CodeTreatment =
  | { readonly kind: "taxed" }
  | { readonly kind: "untaxed" }
  | { readonly kind: "notCovered"; readonly reason: string; readonly sources: readonly string[] };

const UNIFORM_RATE =
  "O regime específico deste código tem alíquota uniforme própria, que a tabela oficial não traz em número.";
const REAL_ESTATE =
  "Este código é de operação com imóvel sujeita a alíquota fixa, que a tabela oficial não traz em número.";
const DEFERRAL =
  "A operação tem diferimento, e as tabelas oficiais não trazem o percentual dele.";
const FUEL =
  "O IBS e a CBS dos combustíveis são calculados sobre a quantidade, com alíquota por unidade de medida, e não sobre o valor da operação.";
const FUEL_SOURCES = ["LC 214/2025, arts. 173 e 174"];
const CREDIT = "Este código registra crédito ou ajuste, e não o imposto de uma operação.";

const NOT_COVERED_CSTS: Readonly<Record<string, string>> = {
  "010": UNIFORM_RATE,
  "011": UNIFORM_RATE,
  "220": REAL_ESTATE,
  "221": REAL_ESTATE,
  "222": "Este código tem redução da base de cálculo, que a calculadora não cobre.",
  "510": DEFERRAL,
  "515": DEFERRAL,
  "550":
    "A operação tem suspensão do IBS e da CBS, que depende das condições do regime. A calculadora não cobre esse caso.",
  "620": FUEL,
  "800": CREDIT,
  "810": CREDIT,
  "811": CREDIT,
  "820":
    "Este código é de operação com tributação em documento específico, que a calculadora não cobre.",
  "830": "Este código registra exclusão da base de cálculo, que a calculadora não cobre.",
};

/**
 * Etanol anidro (EAC) com destinação diversa. A tabela oficial o traz com alíquota padrão, mas a LC
 * 214/2025 cobra combustível por quantidade e o tira das alíquotas de 2026. Sem fonte que resolva o
 * conflito, não é calculado.
 */
const FUEL_AT_STANDARD_RATE = "000005";

const UNTAXED_CSTS: ReadonlySet<string> = new Set(["400", "410"]);
const TAXED_CSTS: ReadonlySet<string> = new Set(["000", "200"]);

/**
 * Só calcula o que é reconhecidamente de alíquota padrão. Um CST novo na tabela cai em "não coberto"
 * até alguém conferir a conta dele.
 */
export function classifyCode(cst: CstEntry, classTrib: ClassTribEntry): CodeTreatment {
  if (classTrib.code === FUEL_AT_STANDARD_RATE) {
    return {
      kind: "notCovered",
      reason:
        "As fontes se contradizem: a tabela oficial traz este código com alíquota padrão, mas a lei calcula o IBS e a CBS dos combustíveis sobre a quantidade e não aplica a eles as alíquotas de 2026.",
      sources: [
        "LC 214/2025, arts. 172, 173 e 179",
        'LC 214/2025, art. 348, III, "b"',
      ],
    };
  }
  if (classTrib.flags.regularTaxation) {
    return {
      kind: "notCovered",
      reason:
        "A operação com a Zona Franca de Manaus ou área de livre comércio tem tributação regular informada à parte, que a calculadora não cobre.",
      sources: [],
    };
  }
  const { requiresTaxation, deferral, monophasic, baseReduction } = cst.flags;
  if (UNTAXED_CSTS.has(cst.code) && !requiresTaxation) {
    return { kind: "untaxed" };
  }
  if (
    TAXED_CSTS.has(cst.code) &&
    classTrib.rateType === "Padrão" &&
    requiresTaxation &&
    !deferral &&
    !monophasic &&
    !baseReduction
  ) {
    return { kind: "taxed" };
  }
  return {
    kind: "notCovered",
    reason: NOT_COVERED_CSTS[cst.code] ?? "A calculadora ainda não cobre este código.",
    sources: cst.code === "620" ? FUEL_SOURCES : [],
  };
}

const SPECIFIC_REGIME_ARTICLES = { first: 172, last: 307 } as const;

/** Código de regime específico (LC 214/2025, arts. 172 a 307), que pode ter base de cálculo própria. */
export function isSpecificRegime({ legalBasis }: ClassTribEntry): boolean {
  const article = Number(/^Art\. (\d+)/.exec(legalBasis.lc214Article ?? "")?.[1] ?? 0);
  return article >= SPECIFIC_REGIME_ARTICLES.first && article <= SPECIFIC_REGIME_ARTICLES.last;
}
