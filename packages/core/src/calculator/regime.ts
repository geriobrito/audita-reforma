import type { IsoDate } from "@audita-reforma/dados";
import { isInPostponedPeriod } from "../rules/postponement.js";
import { isInPeriod } from "../rules/registry/periods.js";
import type { CalculatorRegime, Explanation } from "./types.js";

const CGSN_140 = "Resolução CGSN nº 140/2018";
const TEST_YEAR_SOURCES = ['LC 214/2025, art. 348, III, "c"'];

function explainMei(date: IsoDate): Explanation {
  const isWaived = isInPeriod("meiWaiver", date);
  return {
    reason: `O MEI segue as regras do próprio regime, com valor fixo mensal, e não a conta por operação.${
      isWaived ? " Desde 01/01/2027, também está dispensado de destacar IBS e CBS na nota." : ""
    }`,
    sources: [
      "LC 214/2025, art. 41, § 2º",
      ...(isWaived ? [`${CGSN_140}, art. 106, § 1º, V`] : []),
    ],
  };
}

function explainSimples(date: IsoDate): Explanation {
  return {
    reason: `No Simples Nacional, o IBS e a CBS dependem da receita bruta dos últimos 12 meses e, em alguns serviços, da folha de salários. Esta calculadora não faz essa conta: consulte o percentual no PGDAS-D.${
      isInPostponedPeriod(date)
        ? " Em janeiro e fevereiro de 2027, também falta ato oficial que diga se os percentuais novos já se aplicam."
        : ""
    }`,
    sources: ["LC 214/2025, art. 41, § 2º", "LC 123/2006, art. 18, §§ 1º-A, 5º-K e 24"],
  };
}

/** Por que o regime do contribuinte impede a conta, ou null quando ele usa a do regime regular. */
export function explainRegime(regime: CalculatorRegime, date: IsoDate): Explanation | null {
  if (regime === "regular") {
    return null;
  }
  if (regime === "mei") {
    return explainMei(date);
  }
  if (!isInPeriod("since2027", date)) {
    const testYear =
      "Em 2026, as alíquotas de teste do IBS e da CBS não se aplicam às operações do optante pelo Simples Nacional.";
    return {
      reason:
        regime === "simplesRegular"
          ? `${testYear} A opção pelo regime regular só produz efeito a partir de 01/01/2027.`
          : testYear,
      sources: TEST_YEAR_SOURCES,
    };
  }
  switch (regime) {
    case "simplesRegular":
      return null;
    case "simplesExcess":
      return {
        reason:
          "Acima do sublimite, o IBS segue o regime regular e a CBS continua no Simples Nacional. Esta calculadora não cobre essa combinação.",
        sources: ["LC 123/2006, art. 13-A"],
      };
    case "simples":
      return explainSimples(date);
  }
}
