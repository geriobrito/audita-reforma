import type { ClassTribEntry, IsoDate } from "@audita-reforma/dados";
import { formatIsoDateBr } from "../../calendar-date.js";
import { formatCentsBrl, formatRateScale4Percent } from "../../money.js";
import type { CodeName } from "../actions.js";

/** "O que fazer" dos achados e avisos da NFS-e, com os mesmos critérios dos da NF-e. */

const OFFICIAL_TABLE = "tabela oficial (IT 2025.002 v1.80)";

function describeAdmitted(admitted: readonly string[]): string {
  return admitted.length === 1
    ? `o único admitido na NFS-e é o ${admitted[0]}`
    : `os admitidos na NFS-e são ${admitted.slice(0, -1).join(", ")} e ${admitted.at(-1)}`;
}

/** Ações dos achados: dizem o que corrigir. */
export const NFSE_FINDING_ACTIONS = {
  missingIbsCbs:
    "Informe o CST e o cClassTrib do serviço na declaração (DPS), para a nota sair com a base, as alíquotas e os valores de IBS e CBS.",
  chooseCst: (classTrib: ClassTribEntry | undefined) =>
    `Informe um CST da ${OFFICIAL_TABLE} que corresponda ao serviço.${
      classTrib
        ? ` Para o cClassTrib ${classTrib.code} da nota, a tabela indica o CST ${classTrib.cst}.`
        : ""
    }`,
  chooseClassTrib: (cst: string | null, admitted: readonly string[]) =>
    `Informe um cClassTrib da ${OFFICIAL_TABLE} que corresponda ao serviço.${
      cst !== null && admitted.length > 0
        ? ` Para o CST ${cst}, ${describeAdmitted(admitted)}.`
        : ""
    }`,
  /** knownCst é null quando o CST da nota não existe na tabela oficial. */
  resolveCodeMismatch: (
    classTrib: ClassTribEntry,
    knownCst: string | null,
    admitted: readonly string[],
  ) =>
    knownCst === null
      ? `Confirme se o cClassTrib ${classTrib.code} corresponde ao serviço. Se corresponder, corrija o CST para ${classTrib.cst}, conforme a tabela oficial.`
      : `Confirme qual código corresponde ao serviço. Se for o cClassTrib ${classTrib.code}, corrija o CST para ${classTrib.cst}, conforme a tabela oficial. Se for o CST ${knownCst}, troque o cClassTrib${
          admitted.length > 0 ? `: ${describeAdmitted(admitted)}` : " por um desse CST"
        }.`,
  classTribNotInNfse:
    "Confirme a operação e o tipo de documento. Se a NFS-e for o documento certo, troque o cClassTrib por um que a tabela oficial admita nela.",
  outOfValidity: (name: CodeName, competence: IsoDate) =>
    `Confirme a data de competência. Se estiver certa, troque o ${name} por um vigente em ${formatIsoDateBr(competence)}, conforme a tabela oficial.`,

  wrongReduction: (ofTax: string, tag: string, classTrib: string, officialScale4: number) =>
    `Confirme o cClassTrib. Se o ${classTrib} estiver certo, corrija a redução ${ofTax} (${tag}) para ${formatRateScale4Percent(officialScale4)}, conforme a tabela oficial.`,
  undueReduction: (ofTax: string, cst: string) =>
    `Confirme o CST. Se o CST ${cst} estiver certo, retire a redução ${ofTax}. Se o serviço tiver redução, corrija o CST e o cClassTrib.`,
  wrongEffectiveRate: (ofTax: string, tag: string, expectedScale4: number) =>
    `Confira a alíquota e a redução. Se estiverem certas, corrija a alíquota efetiva ${ofTax} (${tag}) para ${formatRateScale4Percent(expectedScale4)}.`,
  wrongTaxValue: (ofTax: string, tag: string, expectedCents: number) =>
    `Confira a base e a alíquota. Se estiverem certas, corrija o valor ${ofTax} (${tag}) para ${formatCentsBrl(expectedCents)}.`,
  wrongNominalRate: (ofTax: string, tag: string, expectedScale4: number) =>
    `Confirme o cClassTrib e a data de competência. Se estiverem certos, corrija a alíquota ${ofTax} (${tag}) para ${formatRateScale4Percent(expectedScale4)} e refaça o valor do imposto.`,

  wrongIbsTotal: (expectedCents: number) =>
    `Corrija o total do IBS (vIBSTot) para ${formatCentsBrl(expectedCents)}, soma do IBS estadual com o municipal. Se alguma parcela mudar, refaça a soma.`,
  wrongNoteTotal: (expectedCents: number) =>
    `Confira o valor líquido (vLiq). Se estiver certo, corrija o total da nota (vTotNF) para ${formatCentsBrl(expectedCents)}.`,
  wrongBase: (expectedCents: number) =>
    `Confira o valor do serviço, o desconto incondicional, o ISS, o PIS e a COFINS. Se estiverem certos, corrija a base (vBC) para ${formatCentsBrl(expectedCents)} e refaça o IBS e a CBS.`,

  /** required: a NBS que a lei exige, como "da LC 214/2025, Anexo III". */
  incompatibleNbs: (classTrib: string, required: string) =>
    `Confira qual serviço foi prestado e compare com os dois códigos. Se o cClassTrib ${classTrib} estiver certo, corrija a NBS (cNBS) para ${required}. Se a NBS estiver certa, troque o cClassTrib por um que corresponda ao serviço e refaça o IBS e a CBS.`,
} as const;

/** Ações dos avisos: só pedem conferência ou confirmação, nunca correção. */
export const NFSE_NOTICE_ACTIONS = {
  unknownLayout: "Confira a versão do leiaute no XML e, à mão, o IBS e a CBS da nota.",
  simples: "Confirme com o contador do prestador como o IBS e a CBS são apurados nesse regime.",
  unknownRegime: "Confirme com o prestador se ele é optante pelo Simples Nacional ou MEI.",
  invalidCompetence:
    "Confira a data de competência no XML autorizado: é ela que define a alíquota.",
  outOfPeriod: "Confira a data de competência e, à mão, o IBS e a CBS da nota.",
  transcribed: "Confira o IBS e a CBS na nota original, emitida no sistema da prefeitura.",
  specialStatus: "Confira à mão o IBS e a CBS com a decisão ou o ato que deu origem à nota.",
  otherIssuer:
    "Confirme com o tomador ou o intermediário por que a nota foi emitida por ele e confira os valores à mão.",
  govPurchase: "Confira com o ente comprador a alíquota, o redutor e o destino do IBS e da CBS.",
  adjustmentNote: "Compare os valores com os da nota original.",
  specialService:
    "Confira à mão a base, os redutores e a alíquota previstos para esse tipo de operação.",
  divergentTables:
    "Confirme se a operação deve ir na NFS-e ou na DeRE: as tabelas oficiais divergem sobre esse código.",
  uncheckedNbs: (classTrib: string) =>
    `Confira se o serviço prestado é um dos previstos para o cClassTrib ${classTrib} e se a NBS (cNBS) corresponde a ele.`,
  unrecognizedTags:
    "Confira com o responsável pelo sistema emissor o nome e a posição dessas tags no XML.",

  beforeMandatoryDate:
    "Confirme a data de competência. Se estiver certa, confira se o destaque já era feito nesse período.",
  testEnvironment:
    "Confira se a nota é só de teste. Em produção, verifique se o destaque é exigido.",
  invalidServiceCode:
    "Confira o código do serviço (cTribNac) no XML autorizado. Depois, verifique se o destaque é exigido.",
  laterService:
    "Confirme se o serviço está no código certo da lista e acompanhe o início da obrigação.",
  specificRegime:
    "Confirme com o prestador se a operação é registrada na DeRE ou se deve ter o destaque na NFS-e.",
  digitalPlatform:
    "Confirme se o serviço foi prestado ou intermediado por plataforma digital. Se não foi, verifique se o destaque já era exigido.",
  individualIssuer:
    "Confirme se o prestador é contribuinte do IBS e da CBS. Se for, verifique se o destaque já era exigido.",

  untaxedValue: "Confirme se o CST corresponde ao serviço e por que a nota traz esses valores.",
  presumedCredit: "Confira o código e o valor do crédito presumido na tabela oficial.",
  creditOperation: "Confira à mão o motivo e os valores da operação de crédito.",
  regularTaxation:
    "Confira à mão o CST, o cClassTrib e os valores da tributação regular (gTribRegular).",
  deferral: "Confirme com o prestador o percentual de diferimento e a regra que o define.",
  freeTradeZone:
    "Confirme se a operação atende aos requisitos da alíquota zero de CBS (LC 214/2025, arts. 451 e 466).",
  unexpectedRate: (ofTax: string, expectedScale4: number) =>
    `Confira por que a alíquota ${ofTax} não é ${formatRateScale4Percent(expectedScale4)}, a prevista na legislação.`,

  baseAdjustment: "Confira os documentos que comprovam o ajuste e, com eles, a base de cálculo.",
  missingIss: "Confirme com o prestador o ISS devido no serviço e, com ele, confira a base.",
  pisCofins:
    "Confirme com o prestador o PIS e a COFINS devidos no serviço, sem os retidos, e, com eles, confira a base.",
  negativeBase: "Confira o valor do serviço, os descontos e os tributos informados na nota.",

  regimeConflict:
    "Confira o regime do prestador na competência da nota. Se a nota estiver certa, corrija a sua confirmação.",
  pisCofinsConflict:
    "Confirme com o prestador o PIS e a COFINS devidos no serviço. Se a nota estiver certa, corrija a sua confirmação.",
} as const;
