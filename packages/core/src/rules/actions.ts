import { findClassTribsByCst, isValidAtDate } from "@audita-reforma/dados";
import type { ClassTribEntry, IsoDate } from "@audita-reforma/dados";
import { formatIsoDateBr } from "../calendar-date.js";
import { formatCentsBrl, formatRateScale4Percent } from "../money.js";

/**
 * "O que fazer" de cada achado e aviso. O texto só afirma um código, percentual ou valor que venha
 * da tabela oficial, da lei ou do recálculo; o que depende de dado fora da nota, pede para confirmar.
 */

/** Orientação única por nota (site) ou por relatório (CLI), quando há alguma ação. */
export const ACTION_GUIDANCE =
  '"O que fazer" parte só dos dados da nota e não substitui a análise do contador. Se a nota já foi autorizada, confirme antes qual forma de correção é permitida. Depois de corrigir, confira a nota de novo.';

const OFFICIAL_TABLE = "tabela oficial (IT 2025.002 v1.80)";
const MAX_LISTED_CODES = 3;

export type CodeName = "CST" | "cClassTrib";

function joinWithAnd(parts: readonly string[]): string {
  return parts.length < 2
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

/** cClassTrib que o CST admite na NF-e, quando são poucos o bastante para listar. */
function describeAdmittedClassTribs(cst: string, issuedAt: IsoDate | null): string | null {
  const codes = findClassTribsByCst(cst)
    .filter(
      ({ documents, validity }) =>
        documents.nfe && (issuedAt === null || isValidAtDate(validity, issuedAt)),
    )
    .map(({ code }) => code);
  if (codes.length === 0 || codes.length > MAX_LISTED_CODES) {
    return null;
  }
  return codes.length === 1
    ? `o único admitido na NF-e é o ${codes[0]}`
    : `os admitidos na NF-e são ${joinWithAnd(codes)}`;
}

interface GroupDetail {
  readonly group: string;
  readonly purpose: string;
  /** Código que decide se o grupo é exigido. */
  readonly source: CodeName;
  readonly code: string;
}

function fixCodes(source: CodeName): string {
  return source === "CST" ? "corrija o CST e o cClassTrib" : "corrija o cClassTrib";
}

/** Ações dos achados: dizem o que corrigir. */
export const FINDING_ACTIONS = {
  missingIbsCbs: (
    mayBeNonIcmsIssuer: boolean,
    simplesTaxes: string | null = null,
    mayBeIndividual = false,
  ) =>
    `Inclua o grupo IBS/CBS (IBSCBS) no item, com o CST e o cClassTrib da operação, e os totais da nota (IBSCBSTot).${
      simplesTaxes !== null
        ? ` No Simples Nacional sem regime regular, a parte de ${simplesTaxes} vai no grupo gTribSN.`
        : ""
    }${
      mayBeNonIcmsIssuer
        ? " Antes, confirme se o emitente é contribuinte do ICMS: se não for, a obrigação só começa em 01/12/2026."
        : ""
    }${
      mayBeIndividual
        ? ` ${mayBeNonIcmsIssuer ? "Confirme também" : "Antes, confirme"} se o emitente é pessoa física: se for, a obrigação só começa em 01/01/2027.`
        : ""
    }`,
  missingSimplesGroup: (taxes: string, hasMisplacedGroup: boolean) =>
    `Confirme no Portal do Simples Nacional o regime do emitente. Se o declarado na nota estiver certo, ${
      hasMisplacedGroup ? "troque gIBSCBS por gTribSN no item" : "inclua gTribSN no item"
    }, com o percentual e o valor de ${taxes} no Simples, e ajuste os totais (IBSCBSTot). Se não, corrija o CRT e o tpRegimeIBSCBS.`,
  undueIbsCbs:
    "Confirme a finalidade da nota. Se for mesmo de ajuste, avalie retirar o grupo IBSCBS de todos os itens e também os totais (IBSCBSTot), como prevê a NT 2025.002. Se os totais ficarem sem nenhum item com IBSCBS, a nota pode ser rejeitada (rejeição 1118).",
  missingGroup: ({ group, purpose, source, code }: GroupDetail) =>
    `Confirme o ${source} do item. Se o ${source} ${code} estiver certo, inclua o grupo ${group} (${purpose}), exigido pela tabela oficial. Se não, ${fixCodes(source)}.`,
  undueGroup: ({ group, purpose, source, code }: GroupDetail) =>
    `Confirme o ${source} do item. Se o ${source} ${code} estiver certo, retire o grupo ${group} (${purpose}), que a tabela oficial não admite para ele. Se não, ${fixCodes(source)}.`,
  missingGovGroup:
    "Confirme se é compra governamental. Se for, inclua o grupo gTribCompraGov no item. Se não, retire o grupo gCompraGov do cabeçalho da nota.",
  undueGovGroup:
    "Confirme se é compra governamental. Se for, inclua o grupo gCompraGov no cabeçalho da nota. Se não, retire o grupo gTribCompraGov do item.",

  chooseCst: (classTrib: ClassTribEntry | undefined) =>
    `Informe um CST da ${OFFICIAL_TABLE} que corresponda à operação.${
      classTrib
        ? ` Para o cClassTrib ${classTrib.code} da nota, a tabela indica o CST ${classTrib.cst}.`
        : ""
    }`,
  chooseClassTrib: (cst: string | null, issuedAt: IsoDate | null) => {
    const admitted = cst !== null ? describeAdmittedClassTribs(cst, issuedAt) : null;
    return `Informe um cClassTrib da ${OFFICIAL_TABLE} que corresponda à operação.${
      admitted !== null ? ` Para o CST ${cst}, ${admitted}.` : ""
    }`;
  },
  /** knownCst é null quando o CST do item não existe na tabela oficial. */
  resolveCodeMismatch: (
    classTrib: ClassTribEntry,
    knownCst: string | null,
    issuedAt: IsoDate | null,
  ) => {
    if (knownCst === null) {
      return `Confirme se o cClassTrib ${classTrib.code} corresponde à operação. Se corresponder, corrija o CST para ${classTrib.cst}, conforme a tabela oficial.`;
    }
    const admitted = describeAdmittedClassTribs(knownCst, issuedAt);
    return `Confirme qual código corresponde à operação. Se for o cClassTrib ${classTrib.code}, corrija o CST para ${classTrib.cst}, conforme a tabela oficial. Se for o CST ${knownCst}, troque o cClassTrib${
      admitted !== null ? `: ${admitted}` : " por um desse CST"
    }.`;
  },
  classTribNotInNfe:
    "Confirme a operação e o modelo do documento. Se a NF-e for o documento certo, troque o cClassTrib por um que a tabela oficial admita nela.",
  outOfValidity: (name: CodeName, issuedAt: IsoDate) =>
    `Confirme a data de emissão. Se estiver certa, troque o ${name} por um vigente em ${formatIsoDateBr(issuedAt)}, conforme a tabela oficial.`,

  missingReduction: (
    ofTax: string,
    official: { readonly classTrib: string; readonly rateScale4: number } | null,
  ) =>
    official !== null
      ? `Confirme o CST e o cClassTrib. Se estiverem certos, inclua o grupo gRed ${ofTax} com redução de ${formatRateScale4Percent(official.rateScale4)}, prevista na tabela oficial para o cClassTrib ${official.classTrib}.`
      : `Confirme o CST e o cClassTrib. Se o CST estiver certo, inclua o grupo gRed ${ofTax} com a redução que a tabela oficial prevê para o cClassTrib.`,
  missingGovReduction: (ofTax: string, officialScale4: number | null) =>
    `Confirme se é compra governamental. Se for, inclua o grupo gRed ${ofTax} com ${
      officialScale4 !== null ? `pRedAliq de ${formatRateScale4Percent(officialScale4)} e ` : ""
    }a alíquota efetiva já com o redutor. Se não, retire o grupo gCompraGov do cabeçalho da nota.`,
  undueReduction: (ofTax: string, cst: string) =>
    `Confirme o CST do item. Se o CST ${cst} estiver certo, retire o grupo gRed ${ofTax}. Se a operação tiver redução, corrija o CST e o cClassTrib.`,
  wrongReduction: (ofTax: string, classTrib: string, officialScale4: number) =>
    `Confirme o cClassTrib. Se o ${classTrib} estiver certo, corrija a redução ${ofTax} (pRedAliq) para ${formatRateScale4Percent(officialScale4)}, conforme a tabela oficial.`,
  wrongEffectiveRate: (ofTax: string, expectedScale4: number, isGovPurchase: boolean) =>
    `${
      isGovPurchase
        ? "Confira a alíquota, a redução e o redutor de compra governamental. Se estiverem certos"
        : "Confira a alíquota e a redução. Se estiverem certas"
    }, corrija a alíquota efetiva ${ofTax} (pAliqEfet) para ${formatRateScale4Percent(expectedScale4)}.`,

  missingDeferral: (ofTax: string, cst: string) =>
    `Confirme o CST do item. Se o CST ${cst} estiver certo, inclua o grupo gDif ${ofTax} com o percentual de diferimento da operação, que as tabelas oficiais não trazem. Se não, corrija o CST e o cClassTrib.`,
  undueDeferral: (ofTax: string, cst: string) =>
    `Confirme o CST do item. Se o CST ${cst} estiver certo, retire o grupo gDif ${ofTax}. Se houver diferimento, corrija o CST e o cClassTrib.`,
  wrongDeferral: (ofTax: string, expectedCents: number) =>
    `Confira a base, a alíquota e o percentual de diferimento. Se estiverem certos, corrija o valor do diferimento ${ofTax} (vDif) para ${formatCentsBrl(expectedCents)}.`,
  prohibitedRefund: (ofTax: string, since: string) =>
    `Retire o grupo gDevTrib ${ofTax}, proibido na NF-e desde ${since} (NT 2025.002), e refaça o valor do imposto.`,

  wrongTaxValue: (
    label: string,
    expectedCents: number,
    inputs: {
      readonly hasBaseReduction: boolean;
      readonly hasGovReduction: boolean;
      readonly hasDeferral: boolean;
    },
  ) => {
    const checked = joinWithAnd([
      "a base",
      ...(inputs.hasBaseReduction ? ["a redução da base"] : []),
      "a alíquota",
      ...(inputs.hasGovReduction ? ["o redutor de compra governamental"] : []),
      ...(inputs.hasDeferral ? ["o diferimento"] : []),
    ]);
    const right = inputs.hasGovReduction || inputs.hasDeferral ? "certos" : "certas";
    return `Confira ${checked} do item. Se estiverem ${right}, corrija o valor ${label} para ${formatCentsBrl(expectedCents)}.`;
  },
  wrongIbsTotal: (expectedCents: number, isCreditDeducted: boolean) =>
    `Corrija o total do IBS do item (vIBS) para ${formatCentsBrl(expectedCents)}, soma das parcelas da UF e do Município${isCreditDeducted ? ", menos o crédito presumido" : ""}. Se alguma parcela mudar, refaça a soma.`,

  missingTotals: "Inclua os totais de IBS e CBS (IBSCBSTot), com a soma dos itens.",
  wrongTotal: (label: string, expectedCents: number, isMissing: boolean) =>
    `${isMissing ? "Inclua" : "Corrija"} o total ${label}${isMissing ? ", de" : " para"} ${formatCentsBrl(expectedCents)}, soma dos itens. Se algum item mudar, refaça a soma.`,
  /** Total que nenhuma regra de validação confere: a diferença é aviso. */
  uncheckedTotal: (label: string, expectedCents: number, isMissing: boolean) =>
    `Confira os itens. Se estiverem certos, ${isMissing ? "inclua" : "corrija"} o total ${label}${isMissing ? ", de" : " para"} ${formatCentsBrl(expectedCents)}, soma dos itens.`,

  missingSimplesTotal: (ibsCents: number, cbsCents: number) =>
    `Inclua o grupo gTribSN nos totais (IBSCBSTot), com vIBSSN de ${formatCentsBrl(ibsCents)} e vCBSSN de ${formatCentsBrl(cbsCents)}, soma dos itens. Se algum item mudar, refaça a soma.`,
  undueSimplesTotal:
    "Confirme se algum item deveria trazer o grupo do Simples Nacional (gTribSN). Se sim, inclua o grupo no item. Se não, retire gTribSN dos totais (IBSCBSTot).",

  /** source é null quando a alíquota é zero por o cClassTrib exigir tributação regular. */
  wrongNominalRate: (
    ofTax: string,
    tag: string,
    expectedScale4: number,
    source: string | null,
  ) =>
    `Confirme o cClassTrib. Se estiver certo, corrija a alíquota ${ofTax} (${tag}) para ${formatRateScale4Percent(expectedScale4)}${
      source !== null ? ` (${source})` : ", porque o cClassTrib exige tributação regular,"
    } e refaça o valor do imposto.`,
} as const;

const FOLLOW_POSTPONEMENT = " Acompanhe a decisão do STF sobre a data da obrigação.";
/** Comunicado Conjunto RFB/CGIBS de 23/12/2026: orienta, sem criar obrigação. */
const CONSIDER_GROUP =
  "avalie informar o grupo nas próximas notas, como indica a orientação da Receita Federal e do CGIBS.";

/** Ações dos avisos: só pedem conferência ou confirmação, nunca correção. */
export const NOTICE_ACTIONS = {
  unusableTags: (tags: readonly string[]) =>
    `Confira ${tags.length === 1 ? "este dado" : "estes dados"} no XML: ${tags.join(", ")}. Depois, verifique se o grupo é exigido.`,
  individualBeforeStart:
    "Confirme a data de emissão e se o emitente é mesmo pessoa física. A obrigação da pessoa física só começa em 01/01/2027.",
  individualIssuer:
    "Confirme com o emitente se ele é nanoempreendedor e se optou pelo regime regular de IBS e CBS. Se não for nanoempreendedor ou se tiver feito essa opção, confira se o grupo é exigido.",
  divergentSources:
    "Confira o Ato Conjunto RFB/CGIBS nº 4/2026 e a NT 2025.002 e defina o critério para as notas desse período.",
  referencedIssueDate:
    "Confira a data de emissão da nota referenciada e se ela trazia o grupo IBS/CBS.",
  mirrorSupplyInvoice:
    "Compare com o item da nota de fornecimento referenciada: o grupo deve espelhar o dela.",
  fuelTable: "Confira se o combustível está na tabela oficial de tributação monofásica.",
  invalidCfop: (isPostponed: boolean) =>
    `Confira o CFOP do item e se a operação é importação.${isPostponed ? FOLLOW_POSTPONEMENT : ""}`,
  foreignCfop: (isPostponed: boolean) =>
    `Confirme se a operação é importação de bens materiais.${isPostponed ? ` Se for, ${CONSIDER_GROUP}${FOLLOW_POSTPONEMENT}` : ""}`,
  hybridPostponed: `Confirme no Portal do Simples Nacional se o emitente optou pelo regime regular de IBS e CBS. Se optou, ${CONSIDER_GROUP}${FOLLOW_POSTPONEMENT}`,
  mirrorSourceInvoice:
    "Compare o item com a nota de origem e confira se ela trazia esse grupo.",
  simplesRegime:
    "Confirme com o emitente o regime de IBS/CBS e se o grupo do Simples (gTribSN) é devido.",
  optionalIn2025:
    "Confira se o CST corresponde à operação. Em 2025, o preenchimento era facultativo.",
  monophasicStart: (isPostponed: boolean) =>
    isPostponed
      ? `Confira se o item é combustível da tributação monofásica. Se for, ${CONSIDER_GROUP}${FOLLOW_POSTPONEMENT}`
      : "Confira se o item é combustível da tributação monofásica e se a nota é anterior ao início da obrigação.",
  uncertainBan:
    "Confirme a data de emissão, a finalidade da nota e o regime do emitente, e se o grupo era admitido nessa data.",
  lossDebitNote:
    "Confirme se a nota é de débito por perda em estoque e se o cClassTrib corresponde à operação.",

  specialGroup: (label: string) => `Confira manualmente os valores de ${label}.`,
  specialGroupTotal: (label: string) =>
    `Confira se algum item deveria trazer ${label} ou se o total foi informado por engano.`,
  simplesValues:
    "Compare os percentuais com a alíquota efetiva do emitente no mês da operação, calculada no Portal do Simples Nacional.",
  unexpectedSimplesGroup:
    "Confirme o CST do item e, com o emitente, o regime de IBS/CBS. Depois, confira se o grupo gTribSN deveria estar na nota.",
  unexpectedRegularGroup:
    "Confirme com o emitente se ele optou pelo regime regular de IBS e CBS. Se não optou, confira se o grupo gIBSCBS deveria estar na nota.",
  simplesIbsMissing:
    "Confirme com o emitente se o IBS está incluído no Simples na faixa de receita dele.",
  simplesIbsUnexpected:
    "Confirme com o emitente se ele ultrapassou o sublimite e se o IBS está sendo destacado em gIBSCBS.",
  pendingSimplesGroup:
    "Confirme com o emitente a situação da opção pelo Simples Nacional e se os campos do Simples devem ir na nota.",
  simplesUnknownCst:
    "Corrigido o CST, confira a nota de novo para saber se o grupo do Simples é exigido.",
  simplesUntaxedCst:
    "Confirme se o CST corresponde à operação e, com o responsável pelo sistema emissor, se o grupo gTribSN deve ser informado.",
  missingActivityCode:
    "Confirme com o emitente a atividade do item no Simples Nacional e o código que o sistema emissor deveria informar.",
  unexpectedActivityCode:
    "Confirme com o emitente se ele é optante ou tem opção pendente pelo Simples Nacional.",
  meiIbsCbs:
    "Confirme com o emitente se ele é MEI (CRT 4). Se for, o destaque de IBS e CBS não é exigido na nota.",
  incompatibleSimplesCode:
    "Confirme se o cClassTrib corresponde à operação e se o emitente é optante pelo Simples Nacional.",
  postponedSimplesCode:
    "Confira se o cClassTrib corresponde à operação. Na tabela oficial, veja a coluna tpRBSN do código.",
  divergentSimplesCode:
    "Confirme com o emitente o tratamento do combustível no Simples Nacional. As fontes oficiais ainda divergem.",
  inconsistentRegime:
    "Confirme no Portal do Simples Nacional o regime do emitente e compare com o CRT e o tpRegimeIBSCBS da nota.",
  simplesSourceInvoice:
    "Compare os grupos com os da nota de origem e confirme se o grupo do Simples (gTribSN) é devido.",
  simplesDateConflict:
    "Confirme a data do fato gerador. Se for a partir de 01/03/2027, confira se a nota traz os grupos exigidos do optante pelo Simples.",
  hybridBase:
    "Confirme no Portal do Simples Nacional a opção pelo regime regular no semestre e, com o emitente, como a base foi formada.",
  excessCbsRate:
    "Confirme com o emitente se ele ultrapassou o sublimite e não optou pelo regime regular. Nesse caso, a CBS vai em gTribSN, e não em gIBSCBS.",
  simplesTotals:
    "Some vIBSSN e vCBSSN dos itens e compare com os totais do Simples Nacional na nota.",
  unrecognizedTags:
    "Confira com o responsável pelo sistema emissor o nome e a posição dessas tags no XML.",
  regimeConflict:
    "Confira o regime do emitente na data da nota. Se a nota estiver certa, corrija a sua confirmação.",
  invalidIssueDate:
    "Confira a data de emissão no XML autorizado e, com ela, a vigência do CST e do cClassTrib.",
  unknownPresumedCredit:
    "Confira o código do crédito presumido na tabela oficial e se vCredPres deve ser deduzido do vIBS.",
  earlierRefund: "Confirme com o emitente a origem e o valor da devolução de tributo.",
  /** article é o da LC 214/2025 que a tabela oficial indica para o cClassTrib. */
  deferralRate: (article: string | null) =>
    `Confirme com o emitente o percentual de diferimento e a regra que o define${
      article !== null
        ? ` (na tabela oficial, este cClassTrib remete à LC 214/2025, ${article.replace(/^Art\./, "art.")})`
        : ""
    }.`,
  baseReduction: (hasAmount: boolean) =>
    `Confirme se é venda ou revenda de bem de capital usado e ${
      hasAmount
        ? "compare a redução com os dados da nota de aquisição"
        : "se há redução a informar"
    }.`,

  /** source: de onde vem a alíquota prevista, "legislação" ou "NT 2025.002". */
  unexpectedRate: (ofTax: string, expectedScale4: number, source: string) =>
    `Confira por que a alíquota ${ofTax} não é ${formatRateScale4Percent(expectedScale4)}, a prevista na ${source}.`,
  govPurchaseRate: (ofTax: string, expectedScale4: number) =>
    `Confirme se a compra foi presencial e com dispensa de licitação. Se não foi, confira por que a alíquota ${ofTax} não é ${formatRateScale4Percent(expectedScale4)}.`,
  exemptRate: "Compare a alíquota com a da nota de origem ou com o regime do emitente.",
  testEnvironmentRate: (expectedScale4: number) =>
    `Confira se o teste usou de propósito a alíquota de 2027. Em produção, a prevista para 2026 é ${formatRateScale4Percent(expectedScale4)}.`,
  accepted2027Rate: (expectedScale4: number) =>
    `Confira se o emitente usou de propósito a alíquota de 2027. A prevista para a data desta nota é ${formatRateScale4Percent(expectedScale4)}.`,
  postponedRates:
    "Compare a alíquota da nota com a orientação da Receita Federal e do CGIBS, considerando as reduções e as regras próprias da operação. Acompanhe a decisão do STF e o ato que ainda falta. Depois, confira a nota de novo.",
  unpublishedRate: (year: string) =>
    `Confira a nota de novo quando o percentual oficial de ${year} for publicado.`,
  divergentBuyerRate:
    "Confirme com o comprador a alíquota aplicada: a lei e a NT divergem nesse caso.",
  unknownBuyer:
    "Confirme qual é o ente comprador (tpEnteGov) e confira a alíquota prevista para ele.",
  govReduction:
    "Confirme se a compra foi presencial com dispensa de licitação, se tem alíquota nacionalmente uniforme, se o fornecedor é do Simples Nacional ou MEI (LC 214/2025, art. 472, parágrafo único) ou se a nota repete o redutor da nota de origem.",
} as const;
