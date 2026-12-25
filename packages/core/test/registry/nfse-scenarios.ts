import type { NfseFindingId } from "../../src/rules/registry/nfse-findings.js";
import type { NfseNoticeName } from "../../src/rules/registry/nfse-citations.js";
import type { NfseNoticeId } from "../../src/rules/registry/nfse-notices.js";
import { REDUCED_60, buildNfse } from "../nfse-builder.js";
import type { NfseOptions } from "../nfse-builder.js";
import { NFSE_NOTICE_OPTIONS, buildNoticeXml } from "../support/nfse-notice-options.js";
import type { Scenario, ScenarioFile } from "./scenario-parts.js";

/** Nota do regime regular; a data do cenário é a competência. */
const nfse =
  (options: NfseOptions): Scenario =>
  (competence) =>
    buildNfse({ ...options, competence });

/** Muda uma das três parcelas de uma nota com redução de 60%. */
const reduced = (slice: "uf" | "mun" | "cbs", change: NonNullable<NfseOptions["cbs"]>): Scenario =>
  nfse({ ...REDUCED_60, [slice]: { ...REDUCED_60[slice], ...change } });

/** XML que gera cada achado da NFS-e, conforme a competência. */
export const NFSE_FINDING_SCENARIOS: ScenarioFile<NfseFindingId> = {
  "CR101.missingIbsCbs": nfse({ declared: false, calculated: false }),
  "CR102.missing": nfse({ cst: null }),
  "CR102.unknown": nfse({ cst: "999" }),
  // A vigência do código é simulada no teste: na tabela atual, só há CST e cClassTrib vigentes.
  "CR102.expired": nfse({}),
  "CR103.missing": nfse({ cClassTrib: null }),
  "CR103.unknown": nfse({ cClassTrib: "999999" }),
  "CR103.otherCst": nfse({ cClassTrib: "200028" }),
  "CR103.notInNfse": nfse({ cClassTrib: "000002" }),
  "CR103.expired": nfse({}),

  "CR104.gCBS.missingReduction": reduced("cbs", { reduction: null }),
  "CR104.gCBS.undueReduction": nfse({ cbs: { reduction: "60.00" } }),
  "CR104.gCBS.wrongReduction": reduced("cbs", { reduction: "50.00" }),
  "CR104.gCBS.wrongEffectiveRate": reduced("cbs", { effective: "0.80" }),
  "CR104.gCBS.value": nfse({ cbs: { value: "9.99" } }),
  "CR105.gIBSUF.missingReduction": reduced("uf", { reduction: null }),
  "CR105.gIBSUF.undueReduction": nfse({ uf: { reduction: "60.00" } }),
  "CR105.gIBSUF.wrongReduction": reduced("uf", { reduction: "50.00" }),
  "CR105.gIBSUF.wrongEffectiveRate": reduced("uf", { effective: "0.80" }),
  "CR105.gIBSUF.value": nfse({ uf: { value: "9.99" } }),
  "CR105.gIBSMun.missingReduction": reduced("mun", { reduction: null }),
  "CR105.gIBSMun.undueReduction": nfse({ mun: { reduction: "60.00" } }),
  "CR105.gIBSMun.wrongReduction": reduced("mun", { reduction: "50.00" }),
  "CR105.gIBSMun.wrongEffectiveRate": reduced("mun", { effective: "0.80" }),
  "CR105.gIBSMun.value": nfse({ mun: { value: "9.99" } }),

  "CR106.vIBSTot": nfse({ ibsTotal: "5.00" }),
  "CR106.vTotNF": nfse({ total: "900.00" }),
  "CR107.pIBSUF": nfse({ uf: { rate: "0.50" } }),
  "CR107.pIBSMun": nfse({ mun: { rate: "0.50" } }),
  "CR107.pCBS": nfse({ cbs: { rate: "5.00" } }),
  "CR108.vBC": nfse({ base: "500.00" }),
  "CR109.healthNbs": nfse({ ...REDUCED_60, cClassTrib: "200029", nbs: "115021000" }),
  "CR109.sportsEducationNbs": nfse({ ...REDUCED_60, cClassTrib: "200041", nbs: "122051300" }),
};

/** Os avisos usam os mesmos cenários do teste de links; aqui, o primeiro de cada um. */
export const NFSE_NOTICE_SCENARIOS = Object.fromEntries(
  Object.entries(NFSE_NOTICE_OPTIONS).map(([name, options]): [string, Scenario] => [
    `NFSE.${name}`,
    (competence) => buildNoticeXml(name as NfseNoticeName, { ...options[0], competence }),
  ]),
) as ScenarioFile<NfseNoticeId>;
