import type { NfeFindingId, SliceCondition } from "../../src/rules/registry/nfe-findings.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildGTribSn, buildSimplesTotal } from "../nfe-builder.js";
import { dev, dif, red } from "../support/tax-adjustment-xml.js";
import {
  PURE,
  TAXED,
  TAXED_FULL,
  WRONG_RATES,
  nfe,
  nfeWithoutGroup,
  purpose,
  withGroup,
  withSlices,
} from "./scenario-parts.js";
import type { Scenario, ScenarioFile } from "./scenario-parts.js";

const UNTAXED = { cst: "410", cClassTrib: "410001" };
const undue = (inner: string) => nfe(withGroup("410", "410001", inner));
const CREDIT_REVERSAL =
  "<gEstornoCred><vIBSEstCred>1.00</vIBSEstCred><vCBSEstCred>9.00</vCBSEstCred></gEstornoCred>";
const GOV_PURCHASE =
  "<finNFe>1</finNFe><gCompraGov><tpEnteGov>2</tpEnteGov><pRedutor>39.7000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>";

const reduced = (inner: string) => nfe(withGroup("200", "200028", inner));
const deferred = (inner: string) => nfe(withGroup("510", "510001", inner));
/** Cada erro aparece nas três parcelas do item. */
const SLICE_SCENARIOS = {
  missingReduction: reduced(buildGIbsCbs()),
  undueReduction: nfe({ ...TAXED_FULL, inner: withSlices((rate) => red("60.0000", rate)) }),
  wrongReduction: reduced(withSlices(() => red("50.0000", "0.0500"))),
  wrongEffectiveRate: reduced(withSlices(() => red("60.0000", "0.9000"))),
  missingDeferral: deferred(buildGIbsCbs()),
  undueDeferral: nfe({ ...TAXED_FULL, inner: withSlices(() => dif("50.0000", "1.00")) }),
  wrongDeferral: deferred(withSlices(() => dif("40.0000", "7.00"))),
  refund: nfe({ ...TAXED_FULL, inner: withSlices(() => dev("0.50")) }),
  value: nfe({
    ...TAXED_FULL,
    inner: buildGIbsCbs({ ibsUfValue: "2.00", ibsMunValue: "3.00", cbsValue: "8.00" }),
  }),
} as const satisfies Readonly<Record<SliceCondition, Scenario>>;

/** Total que não fecha com o item: troca um trecho do total certo. */
function wrongTotal(right: string, wrong: string): Scenario {
  if (!DEFAULT_TOTAL.includes(right)) {
    throw new Error(`Trecho fora do total: ${right}`);
  }
  return nfe({ ...TAXED_FULL, total: DEFAULT_TOTAL.replace(right, wrong) });
}
const REVERSAL_TOTAL = wrongTotal(
  "</IBSCBSTot>",
  "<gEstornoCred><vIBSEstCred>5.00</vIBSEstCred><vCBSEstCred>5.00</vCBSEstCred></gEstornoCred></IBSCBSTot>",
);
const simplesTotals = (total: string) =>
  nfe({
    ...TAXED,
    emit: PURE,
    inner: buildGTribSn(),
    total: `<IBSCBSTot>${total}</IBSCBSTot>`,
  });

/** XML que gera cada achado da NF-e, conforme a data de emissão. */
export const NFE_FINDING_SCENARIOS: ScenarioFile<NfeFindingId> = {
  "CR001.missingIbsCbs": nfeWithoutGroup(),
  "CR001.missingIbsCbsSimples": nfeWithoutGroup({ emit: PURE }),
  "CR001.undueIbsCbs": nfe({ ...TAXED_FULL, ide: purpose("3") }),
  "CR001.missing.gTribSN": nfe({ ...TAXED, emit: PURE }),
  "CR001.missing.gIBSCBS": nfe(TAXED),
  "CR001.missing.gIBSCBSMono": nfe({ cst: "620", cClassTrib: "620001" }),
  "CR001.missing.gTransfCred": nfe({ cst: "800", cClassTrib: "800001" }),
  "CR001.missing.gAjusteCompet": nfe({ cst: "811", cClassTrib: "811001" }),
  "CR001.missing.gCredPresIBSZFM": nfe({ cst: "810", cClassTrib: "810001" }),
  "CR001.missing.gTribRegular": nfe(withGroup("550", "550001", buildGIbsCbs())),
  "CR001.missing.gEstornoCred": nfe({ cst: "410", cClassTrib: "410026" }),
  "CR001.undue.gIBSCBS": undue(buildGIbsCbs()),
  "CR001.undue.gIBSCBSMono": undue("<gIBSCBSMono/>"),
  "CR001.undue.gTransfCred": undue("<gTransfCred/>"),
  "CR001.undue.gAjusteCompet": undue("<gAjusteCompet/>"),
  "CR001.undue.gCredPresIBSZFM": undue("<gCredPresIBSZFM/>"),
  "CR001.undue.gTribRegular": nfe({
    ...TAXED_FULL,
    inner: buildGIbsCbs({ extra: "<gTribRegular/>" }),
  }),
  "CR001.undue.gEstornoCred": undue(CREDIT_REVERSAL),
  "CR001.missing.gTribCompraGov": nfe({ ...TAXED_FULL, ide: GOV_PURCHASE }),
  "CR001.undue.gTribCompraGov": nfe({
    ...TAXED_FULL,
    inner: buildGIbsCbs({ extra: "<gTribCompraGov/>" }),
  }),

  "CR002.missing": nfe({ ...TAXED, cst: "" }),
  "CR002.unknown": nfe({ ...TAXED, cst: "999" }),
  // Nenhum CST da tabela atual tem vigência: o teste simula um que vale só em 01/01/2026.
  "CR002.expired": nfe(TAXED_FULL),
  "CR003.missing": nfe({ ...TAXED, cClassTrib: "" }),
  "CR003.unknown": nfe({ ...TAXED, cClassTrib: "999999" }),
  "CR003.otherCst": nfe({ ...UNTAXED, cClassTrib: "200028" }),
  "CR003.notInNfe": nfe({ cst: "220", cClassTrib: "220001" }),
  // Vale só em 01/01/2026.
  "CR003.expired": nfe({ cst: "220", cClassTrib: "220001" }),

  "CR004.gCBS.missingReduction": SLICE_SCENARIOS.missingReduction,
  "CR004.gCBS.undueReduction": SLICE_SCENARIOS.undueReduction,
  "CR004.gCBS.wrongReduction": SLICE_SCENARIOS.wrongReduction,
  "CR004.gCBS.wrongEffectiveRate": SLICE_SCENARIOS.wrongEffectiveRate,
  "CR004.gCBS.missingDeferral": SLICE_SCENARIOS.missingDeferral,
  "CR004.gCBS.undueDeferral": SLICE_SCENARIOS.undueDeferral,
  "CR004.gCBS.wrongDeferral": SLICE_SCENARIOS.wrongDeferral,
  "CR004.gCBS.refund": SLICE_SCENARIOS.refund,
  "CR004.gCBS.value": SLICE_SCENARIOS.value,
  "CR005.gIBSUF.missingReduction": SLICE_SCENARIOS.missingReduction,
  "CR005.gIBSUF.undueReduction": SLICE_SCENARIOS.undueReduction,
  "CR005.gIBSUF.wrongReduction": SLICE_SCENARIOS.wrongReduction,
  "CR005.gIBSUF.wrongEffectiveRate": SLICE_SCENARIOS.wrongEffectiveRate,
  "CR005.gIBSUF.missingDeferral": SLICE_SCENARIOS.missingDeferral,
  "CR005.gIBSUF.undueDeferral": SLICE_SCENARIOS.undueDeferral,
  "CR005.gIBSUF.wrongDeferral": SLICE_SCENARIOS.wrongDeferral,
  "CR005.gIBSUF.refund": SLICE_SCENARIOS.refund,
  "CR005.gIBSUF.value": SLICE_SCENARIOS.value,
  "CR005.gIBSMun.missingReduction": SLICE_SCENARIOS.missingReduction,
  "CR005.gIBSMun.undueReduction": SLICE_SCENARIOS.undueReduction,
  "CR005.gIBSMun.wrongReduction": SLICE_SCENARIOS.wrongReduction,
  "CR005.gIBSMun.wrongEffectiveRate": SLICE_SCENARIOS.wrongEffectiveRate,
  "CR005.gIBSMun.missingDeferral": SLICE_SCENARIOS.missingDeferral,
  "CR005.gIBSMun.undueDeferral": SLICE_SCENARIOS.undueDeferral,
  "CR005.gIBSMun.wrongDeferral": SLICE_SCENARIOS.wrongDeferral,
  "CR005.gIBSMun.refund": SLICE_SCENARIOS.refund,
  "CR005.gIBSMun.value": SLICE_SCENARIOS.value,
  "CR005.vIBS": nfe({ ...TAXED_FULL, inner: buildGIbsCbs({ ibsValue: "4.00" }) }),

  "CR006.missingTotals": nfe({ ...TAXED_FULL, total: "" }),
  "CR006.IBSCBSTot.vBCIBSCBS": wrongTotal("<vBCIBSCBS>1000.00", "<vBCIBSCBS>999.00"),
  "CR006.IBSCBSTot.gIBS.gIBSUF.vDif": wrongTotal("<gIBSUF><vDif>0.00", "<gIBSUF><vDif>5.00"),
  "CR006.IBSCBSTot.gIBS.gIBSUF.vDevTrib": wrongTotal(
    "<gIBSUF><vDif>0.00</vDif><vDevTrib>0.00",
    "<gIBSUF><vDif>0.00</vDif><vDevTrib>5.00",
  ),
  "CR006.IBSCBSTot.gIBS.gIBSUF.vIBSUF": wrongTotal("<vIBSUF>1.00", "<vIBSUF>5.00"),
  "CR006.IBSCBSTot.gIBS.gIBSMun.vDif": wrongTotal("<gIBSMun><vDif>0.00", "<gIBSMun><vDif>5.00"),
  "CR006.IBSCBSTot.gIBS.gIBSMun.vDevTrib": wrongTotal(
    "<gIBSMun><vDif>0.00</vDif><vDevTrib>0.00",
    "<gIBSMun><vDif>0.00</vDif><vDevTrib>5.00",
  ),
  "CR006.IBSCBSTot.gIBS.gIBSMun.vIBSMun": wrongTotal("<vIBSMun>0.00", "<vIBSMun>5.00"),
  "CR006.IBSCBSTot.gIBS.vIBS": wrongTotal("<vIBS>1.00", "<vIBS>5.00"),
  "CR006.IBSCBSTot.gIBS.vCredPres": wrongTotal("</vIBS><vCredPres>0.00", "</vIBS><vCredPres>5.00"),
  "CR006.IBSCBSTot.gIBS.vCredPresCondSus": wrongTotal(
    "<vCredPresCondSus>0.00</vCredPresCondSus></gIBS>",
    "<vCredPresCondSus>5.00</vCredPresCondSus></gIBS>",
  ),
  "CR006.IBSCBSTot.gCBS.vDif": wrongTotal("<gCBS><vDif>0.00", "<gCBS><vDif>5.00"),
  "CR006.IBSCBSTot.gCBS.vDevTrib": wrongTotal(
    "<gCBS><vDif>0.00</vDif><vDevTrib>0.00",
    "<gCBS><vDif>0.00</vDif><vDevTrib>5.00",
  ),
  "CR006.IBSCBSTot.gCBS.vCBS": wrongTotal("<vCBS>9.00", "<vCBS>5.00"),
  "CR006.IBSCBSTot.gCBS.vCredPres": wrongTotal("</vCBS><vCredPres>0.00", "</vCBS><vCredPres>5.00"),
  "CR006.IBSCBSTot.gCBS.vCredPresCondSus": wrongTotal(
    "<vCredPresCondSus>0.00</vCredPresCondSus></gCBS>",
    "<vCredPresCondSus>5.00</vCredPresCondSus></gCBS>",
  ),
  "CR006.IBSCBSTot.gEstornoCred.vIBSEstCred": REVERSAL_TOTAL,
  "CR006.IBSCBSTot.gEstornoCred.vCBSEstCred": REVERSAL_TOTAL,
  "CR006.missingSimplesTotal": simplesTotals(""),
  "CR006.undueSimplesTotal": nfe({
    ...TAXED_FULL,
    total: DEFAULT_TOTAL.replace("</IBSCBSTot>", `${buildSimplesTotal()}</IBSCBSTot>`),
  }),
  "CR006.IBSCBSTot.gTribSN.vIBSSN": simplesTotals(buildSimplesTotal("1.00")),
  "CR006.IBSCBSTot.gTribSN.vCBSSN": simplesTotals(buildSimplesTotal("0.10", "7.00")),

  "CR007.pIBSUF": nfe(WRONG_RATES),
  "CR007.pIBSMun": nfe(WRONG_RATES),
  "CR007.pCBS": nfe(WRONG_RATES),
  "CR007.pCBS2027": nfe(WRONG_RATES),
  "CR007.regularTaxation": nfe(
    withGroup(
      "550",
      "550001",
      buildGIbsCbs({ ibsMunRate: "0.0500", ibsMunValue: "0.50", extra: "<gTribRegular/>" }),
    ),
  ),
};
