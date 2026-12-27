import type { NfeNoticeId } from "../../src/rules/registry/nfe-notices.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildGTribSn, buildSimplesTotal } from "../nfe-builder.js";
import { dev, dif } from "../support/tax-adjustment-xml.js";
import {
  ACTIVITY,
  EXCESS,
  GOV_CONSORTIUM,
  GOV_STATE,
  HYBRID,
  MEI,
  PURE,
  TAXED,
  TAXED_FULL,
  WRONG_RATES,
  movedAcrossStart,
  nfe,
  nfeWithoutGroup,
  pending,
  purpose,
  withGroup,
  withSlices,
} from "./scenario-parts.js";
import type { ScenarioFile } from "./scenario-parts.js";

const MONOPHASIC = { cst: "620", cClassTrib: "620001" };
/** tpRBSN 9 na tabela oficial. */
const INCOMPATIBLE = { cst: "410", cClassTrib: "410006" };
const SIMPLES_ITEM = { ...TAXED, inner: buildGTribSn() };
/** CPF fictício: o núcleo confere só o formato. */
const INDIVIDUAL = "<CPF>00000000191</CPF><CRT>3</CRT>";
const REFUND = { ...TAXED_FULL, inner: withSlices(() => dev("0.50")) };
const ZFM = buildGIbsCbs().replace("</pCBS>", "</pCBS><gALCZFMCBS/>");
const RATES_2027 = buildGIbsCbs({
  ibsUfRate: "0.0500",
  ibsMunRate: "0.0500",
  cbsRate: "10.4000",
});

/** XML que gera cada aviso da NF-e, conforme a data de emissão. */
export const NFE_NOTICE_SCENARIOS: ScenarioFile<NfeNoticeId> = {
  "NFE.invalidIssueDate": nfe(TAXED_FULL),
  "NFE.regimeConflict": nfe(TAXED_FULL),
  "NFE.specialGroup": nfe({ ...TAXED_FULL, inner: ZFM }),
  "NFE.unrecognizedTags": nfe({ ...TAXED_FULL, inner: `${buildGIbsCbs()}<xNovo>1</xNovo>` }),
  "NFE.monophasicTotal": nfe({
    ...TAXED_FULL,
    total: DEFAULT_TOTAL.replace("</IBSCBSTot>", "<gMono/></IBSCBSTot>"),
  }),
  "NFE.deferralRate": nfe(
    withGroup(
      "510",
      "510001",
      withSlices(() => dif("40.0000", "7.00")),
    ),
  ),
  "NFE.baseReduction": nfe(
    withGroup(
      "222",
      "222001",
      buildGIbsCbs().replace(
        "</vBC>",
        "</vBC><gRedBC><vRedBCIBS>100.00</vRedBCIBS><vRedBCCBS>100.00</vRedBCCBS></gRedBC>",
      ),
    ),
  ),

  "CR001.unusableTags": nfe({ ...TAXED, ide: "" }),
  "CR001.simplesDateConflict": (date) =>
    nfeWithoutGroup({ emit: PURE, ide: movedAcrossStart(date) })(date),
  "CR001.individualBeforeStart": nfeWithoutGroup({ emit: INDIVIDUAL }),
  "CR001.individualIssuer": nfeWithoutGroup({ emit: INDIVIDUAL }),
  "CR001.divergentObligationStart": nfeWithoutGroup(),
  "CR001.referencedInvoice": nfeWithoutGroup({ ide: purpose("4") }),
  "CR001.refusalReturn": nfeWithoutGroup({
    ide: purpose("5", "<tpNFCredito>03</tpNFCredito>"),
  }),
  "CR001.fuelProduct": nfeWithoutGroup({
    prod: "<comb><cProdANP>210203001</cProdANP></comb>",
  }),
  "CR001.invalidCfop": nfeWithoutGroup({ cfop: "9999" }),
  "CR001.foreignCfop": nfeWithoutGroup({ cfop: "3102" }),
  "CR001.postponedInvalidCfop": nfeWithoutGroup({ cfop: "9999" }),
  "CR001.postponedForeignCfop": nfeWithoutGroup({ cfop: "3102" }),
  "CR001.hybridPostponed": nfeWithoutGroup({ emit: HYBRID }),
  "CR001.mirroredGroup": nfe({ ...TAXED, ide: purpose("4") }),
  "CR001.simplesWithoutRegime": nfe({ ...TAXED, emit: PURE }),
  "CR001.optionalIn2025": nfe(TAXED),
  "CR001.mirroredMonophasic": nfe({ ...MONOPHASIC, ide: purpose("4") }),
  "CR001.monophasicBeforeStart": nfe(MONOPHASIC),
  "CR001.monophasicBeforeSimples": nfe({ ...MONOPHASIC, emit: PURE }),
  "CR001.monophasicPostponed": nfe(MONOPHASIC),
  "CR001.lossDebitNote": nfe({
    ...withGroup(
      "410",
      "410001",
      "<gEstornoCred><vIBSEstCred>1.00</vIBSEstCred><vCBSEstCred>9.00</vCBSEstCred></gEstornoCred>",
    ),
    ide: purpose("6", "<tpNFDebito>07</tpNFDebito>"),
  }),

  "CR001.adjustmentBeforeBan": nfe({ ...TAXED_FULL, ide: purpose("3") }),
  "CR001.meiMirror": nfe({ ...TAXED_FULL, emit: MEI, ide: purpose("4") }),
  "CR001.meiBeforeGuidance": nfe({ ...TAXED_FULL, emit: MEI }),
  "CR001.meiPurposeUnknown": nfe({ ...TAXED_FULL, emit: MEI, ide: "" }),
  "CR001.meiGuidance": nfe({ ...TAXED_FULL, emit: MEI }),
  "CR001.meiWaiver": nfe({ ...TAXED_FULL, emit: MEI }),

  "CR001.simplesValues": nfe({ ...SIMPLES_ITEM, emit: PURE }),
  "CR001.unexpectedSimplesGroup": nfe({
    ...TAXED_FULL,
    emit: HYBRID,
    inner: buildGIbsCbs() + buildGTribSn(),
  }),
  "CR001.simplesIbsMissing": nfe({
    ...TAXED,
    emit: PURE,
    inner: buildGTribSn({ ibsValue: null }),
  }),
  "CR001.simplesIbsUnexpected": nfe({
    ...TAXED_FULL,
    emit: EXCESS,
    inner: buildGIbsCbs() + buildGTribSn(),
  }),
  "CR001.simplesUnknownCst": nfe({ cst: "999", cClassTrib: "999999", emit: PURE }),
  "CR001.pendingSimplesGroup": nfe({ ...TAXED_FULL, emit: pending("2") }),
  "CR001.simplesUntaxedCst": nfe({ cst: "410", cClassTrib: "410005", emit: PURE }),
  "CR001.unexpectedRegularGroup": nfe({ ...TAXED_FULL, emit: PURE }),
  "CR001.unexpectedActivityCode": nfe({ ...TAXED_FULL, prod: ACTIVITY }),
  "CR001.missingActivityCode": nfe({ ...SIMPLES_ITEM, emit: PURE }),
  "CR001.divergentSimplesCode": nfe({ ...MONOPHASIC, emit: PURE }),
  "CR001.postponedSimplesCode": nfe({ ...INCOMPATIBLE, emit: PURE }),
  "CR001.incompatibleSimplesCode": nfe({ ...INCOMPATIBLE, emit: PURE }),
  "CR001.simplesUncertainDates": (date) =>
    nfe({ ...TAXED_FULL, emit: PURE, ide: movedAcrossStart(date) })(date),
  "CR001.inconsistentRegime": nfe({
    ...TAXED_FULL,
    emit: "<CRT>1</CRT><tpRegimeIBSCBS>2</tpRegimeIBSCBS>",
  }),
  "CR001.simplesSourceInvoice": nfe({ ...SIMPLES_ITEM, emit: PURE, ide: purpose("4") }),
  "CR001.hybridBase": nfe({ ...TAXED_FULL, emit: HYBRID }),

  "CR004.earlierRefund": nfe(REFUND),
  "CR005.earlierRefund": nfe(REFUND),
  "CR005.unknownPresumedCredit": nfe(
    withGroup(
      "000",
      "000001",
      `${buildGIbsCbs()}<gCredPresOper><vBCCredPres>1000.00</vBCCredPres><cCredPres>99</cCredPres><gIBSCredPres><pCredPres>1.0000</pCredPres><vCredPres>0.50</vCredPres></gIBSCredPres></gCredPresOper>`,
    ),
  ),
  "CR006.simplesTotalsBeforeStart": nfe({
    ...SIMPLES_ITEM,
    emit: PURE,
    total: `<IBSCBSTot>${buildSimplesTotal()}</IBSCBSTot>`,
  }),
  "CR006.simplesTotalsSourceInvoice": nfe({ ...SIMPLES_ITEM, emit: PURE, ide: purpose("4") }),

  "CR007.govReductionUnpublished": nfe({ ...TAXED_FULL, ide: GOV_STATE }),
  "CR007.govReductionMismatch": nfe({ ...TAXED_FULL, ide: GOV_STATE }),
  "CR007.excessCbs": nfe({ ...TAXED_FULL, emit: EXCESS }),
  "CR007.exemptRate": nfe({ ...WRONG_RATES, ide: purpose("4") }),
  "CR007.testEnvironmentRate": nfe({
    ...WRONG_RATES,
    ide: "<tpAmb>2</tpAmb><finNFe>1</finNFe>",
  }),
  "CR007.accepted2027Rate": nfe({ ...TAXED_FULL, inner: RATES_2027 }),
  "CR007.govPurchaseRate": nfe({ ...WRONG_RATES, ide: GOV_STATE }),
  "CR007.zfmCbsRate": nfe({ ...TAXED_FULL, inner: ZFM }),
  "CR007.regularTaxationRate": nfe(
    withGroup("550", "550001", buildGIbsCbs({ extra: "<gTribRegular/>" })),
  ),
  "CR007.nonStandardRate": nfe({ ...WRONG_RATES, cst: "510", cClassTrib: "510001" }),
  "CR007.testEnvironmentCbs2027": nfe({
    ...WRONG_RATES,
    ide: "<tpAmb>2</tpAmb><finNFe>1</finNFe>",
  }),
  "CR007.rate2025": nfe(WRONG_RATES),
  "CR007.transitionIbsRate": nfe(WRONG_RATES),
  "CR007.postponedRates": nfe(TAXED_FULL),
  "CR007.divergentBuyerRate": nfe({ ...TAXED_FULL, ide: GOV_CONSORTIUM }),
  "CR007.unknownBuyer": nfe({
    ...TAXED_FULL,
    ide: GOV_CONSORTIUM.replace("<tpEnteGov>5", "<tpEnteGov>9"),
  }),
  "CR007.unpublishedRate": nfe(TAXED_FULL),
};
