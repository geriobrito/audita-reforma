import {
  CORE_VERSION,
  calculateIbsCbs,
  formatCentsBrl,
  formatRateScale4Percent,
  parseMoneyToCents,
} from "@audita-reforma/core";
import type {
  CalculatedTax,
  CalculatorInput,
  CalculatorRegime,
  CalculatorResult,
} from "@audita-reforma/core";
import { findClassTrib, findCst, getAllClassTribs } from "@audita-reforma/dados";
import type { ClassTribEntry } from "@audita-reforma/dados";

/** Aviso fixo da tela e do texto copiado. */
export const SIMULATION_NOTICE =
  "Simulação. Não substitui a nota fiscal, a apuração nem a calculadora oficial da Receita Federal.";

/** O que a pessoa digitou. Fica só na memória da página: nada é gravado, enviado ou posto no endereço. */
export interface CalculatorForm {
  readonly date: string;
  readonly regime: CalculatorRegime;
  readonly classTribCode: string;
  readonly operation: string;
  readonly excluded: string;
}

export const REGIME_LABELS: Readonly<Record<CalculatorRegime, string>> = {
  regular: "Regime regular (fora do Simples e do MEI)",
  simples: "Simples Nacional",
  simplesRegular: "Simples Nacional com IBS e CBS no regime regular",
  simplesExcess: "Simples Nacional acima do sublimite",
  mei: "MEI",
};

export function createEmptyForm(now: Date = new Date()): CalculatorForm {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${month}-${day}`,
    regime: "regular",
    classTribCode: "",
    operation: "",
    excluded: "",
  };
}

const BRL_VALUE = /^(?:R\$)?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/** "1.234,56" -> 123456. null quando o texto não é um valor em reais sem dúvida, como "1234.56". */
export function parseBrlToCents(text: string): number | null {
  const [, reais, cents = ""] = BRL_VALUE.exec(text.trim()) ?? [];
  if (reais === undefined) {
    return null;
  }
  try {
    return parseMoneyToCents(`${reais.replaceAll(".", "")}.${cents.padEnd(2, "0")}`, "valor");
  } catch {
    // Acima do limite do leiaute da nota.
    return null;
  }
}

export interface FormEvaluation {
  readonly input: CalculatorInput;
  /** Mensagem por campo preenchido que precisa de correção. */
  readonly errors: Partial<Readonly<Record<keyof CalculatorForm, string>>>;
  /** null enquanto falta preencher ou corrigir algum campo. */
  readonly result: Exclude<CalculatorResult, { status: "invalid" }> | null;
}

const MONEY_ERROR = "Use só números, com vírgula nos centavos. Exemplo: 1.234,56.";

export function evaluateForm(form: CalculatorForm): FormEvaluation {
  const hasExcluded = form.excluded.trim() !== "";
  const operationCents = parseBrlToCents(form.operation);
  const excludedCents = hasExcluded ? parseBrlToCents(form.excluded) : 0;
  const input: CalculatorInput = {
    date: form.date,
    regime: form.regime,
    classTribCode: form.classTribCode,
    operationCents: operationCents ?? Number.NaN,
    excludedCents: excludedCents ?? Number.NaN,
  };
  const errors: { -readonly [Field in keyof CalculatorForm]?: string } = {};
  if (form.operation.trim() !== "" && operationCents === null) {
    errors.operation = MONEY_ERROR;
  }
  if (excludedCents === null) {
    errors.excluded = MONEY_ERROR;
  }
  const result = calculateIbsCbs(input);
  if (result.status !== "invalid") {
    return { input, errors, result };
  }
  if (result.field === "excludedCents") {
    errors.excluded ??= result.reason;
  }
  return { input, errors, result: null };
}

/** Orientação enquanto não há resultado. */
export function describePending(form: CalculatorForm, { errors }: FormEvaluation): string {
  const missing = [
    form.date === "" ? "a data da operação" : null,
    form.classTribCode === "" ? "o cClassTrib" : null,
    form.operation.trim() === "" ? "o valor da operação" : null,
  ].filter((name) => name !== null);
  if (missing.length > 0) {
    const last = missing.pop();
    return `Preencha ${missing.length > 0 ? `${missing.join(", ")} e ` : ""}${last} para ver o resultado.`;
  }
  return Object.keys(errors).length > 0
    ? "Corrija o campo indicado para ver o resultado."
    : "Confira os dados para ver o resultado.";
}

const normalize = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const SEARCH_INDEX: ReadonlyArray<{ readonly entry: ClassTribEntry; readonly text: string }> =
  getAllClassTribs().map((entry) => ({
    entry,
    text: normalize(
      `${entry.code} ${entry.name} ${entry.description} ${findCst(entry.cst)?.description ?? ""}`,
    ),
  }));

/** Busca local por código ou por palavras, sem diferenciar acento nem maiúscula. */
export function searchClassTribs(query: string): readonly ClassTribEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return SEARCH_INDEX.filter(({ text }) => words.every((word) => text.includes(word))).map(
    ({ entry }) => entry,
  );
}

/** 9000 -> "0,9%": sem os zeros à direita, que não dizem nada para quem lê. */
export function formatPercent(rateScale4: number): string {
  return formatRateScale4Percent(rateScale4).replace(/,?0+%$/, "%");
}

/** "2026-12-15" -> "15/12/2026" */
export function formatDate(date: string): string {
  return date.split("-").reverse().join("/");
}

const describeTax = (name: string, tax: CalculatedTax): string =>
  `${name}: ${formatCentsBrl(tax.valueCents)} (alíquota ${formatPercent(tax.nominalRateScale4)}, redução ${formatPercent(tax.reductionScale4)}, alíquota efetiva ${formatPercent(tax.effectiveRateScale4)})`;

const listItems = (title: string, items: readonly string[]): readonly string[] =>
  items.length === 0 ? [] : ["", title, ...items.map((item) => `- ${item}`)];

/** Texto simples do resultado, com o aviso de simulação no começo. */
export function buildCopyText(
  form: CalculatorForm,
  { input, result }: FormEvaluation & { readonly result: NonNullable<FormEvaluation["result"]> },
): string {
  const classTrib = findClassTrib(form.classTribCode);
  const cst = classTrib && findCst(classTrib.cst);
  // No Simples e no MEI, a resposta não depende do código nem dos valores.
  const usesOperation = result.status !== "notCalculated" || result.cause !== "regime";
  const lines = [
    "Audita Reforma: simulação de IBS e CBS",
    SIMULATION_NOTICE,
    "",
    `Data da operação: ${formatDate(form.date)}`,
    `Regime: ${REGIME_LABELS[form.regime]}`,
  ];
  if (usesOperation && classTrib && cst) {
    lines.push(
      `CST: ${cst.code} (${cst.description})`,
      `cClassTrib: ${classTrib.code} (${classTrib.name})`,
    );
  }
  if (result.status === "calculated") {
    const { cbs, ibsUf, ibsMun, ibsCents, baseCents, notices, isEstimate } = result;
    lines.push(
      `Valor da operação: ${formatCentsBrl(input.operationCents)}`,
      `Valores fora da base: ${formatCentsBrl(input.excludedCents)}`,
      `Base de cálculo: ${formatCentsBrl(baseCents)}`,
      "",
      isEstimate ? "Resultado (estimativa)" : "Resultado",
      describeTax("CBS", cbs),
      describeTax("IBS estadual", ibsUf),
      describeTax("IBS municipal", ibsMun),
      `IBS total: ${formatCentsBrl(ibsCents)}`,
      ...listItems("Avisos", notices),
    );
  } else {
    lines.push(
      "",
      `${result.status === "untaxed" ? "Sem IBS e CBS a calcular" : "Não calculado"}: ${result.reason}`,
    );
  }
  lines.push(
    ...listItems("Fontes", result.sources),
    "",
    `Núcleo v${CORE_VERSION} · https://auditareforma.com.br/#calculadora`,
  );
  return lines.join("\n");
}
