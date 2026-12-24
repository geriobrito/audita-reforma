import { isInPeriod } from "../../src/rules/registry/periods.js";
import { DEFAULT_TOTAL, EMPTY_TOTAL, buildGIbsCbs, buildNfe } from "../nfe-builder.js";
import type { NfeOptions } from "../nfe-builder.js";

/** Peças sintéticas dos cenários do registro. */

/** Monta o XML do cenário para a data da nota; null é nota sem data. */
export type Scenario = (date: string | null) => string;
/** Um cenário por entrada: sem ele, o arquivo não compila. */
export type ScenarioFile<Id extends string> = Readonly<Record<Id, Scenario>>;

interface NfeScenarioOptions extends NfeOptions {
  readonly cfop?: string;
}

export const TAXED = { cst: "000", cClassTrib: "000001" };
export const TAXED_FULL = { ...TAXED, inner: buildGIbsCbs(), total: DEFAULT_TOTAL };
/** Alíquotas que não valem em ano nenhum. */
export const WRONG_RATES = {
  ...TAXED_FULL,
  inner: buildGIbsCbs({ ibsUfRate: "0.2000", ibsMunRate: "0.3000", cbsRate: "5.0000" }),
};
export const PURE = "<CRT>1</CRT>";
export const EXCESS = "<CRT>2</CRT>";
export const HYBRID = "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>";
export const MEI = "<CRT>4</CRT>";
export const ACTIVITY = "<cAtivSN>01</cAtivSN>";
export const pending = (type: string): string =>
  `<CRT>3</CRT><tpRegimeIBSCBS>${type}</tpRegimeIBSCBS>`;
export const purpose = (code: string, extra = ""): string => `<finNFe>${code}</finNFe>${extra}`;

const govPurchase = (entity: string): string =>
  `<finNFe>1</finNFe><gCompraGov><tpEnteGov>${entity}</tpEnteGov><pRedutor>10.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>`;
/** Compra governamental com redutor diferente do fixado para 2027. */
export const GOV_STATE = govPurchase("2");
export const GOV_CONSORTIUM = govPurchase("5");

/** Data de saída do outro lado do início da obrigação do Simples. */
export const movedAcrossStart = (date: string | null): string =>
  `<dhSaiEnt>${isInPeriod("simplesObligation", date) ? "2027-02-10" : "2027-03-10"}T10:00:00-03:00</dhSaiEnt><finNFe>1</finNFe>`;

/** Um subgrupo em cada tributo do item. */
export const withSlices = (groups: (rate: string) => string): string =>
  buildGIbsCbs()
    .replace("</pIBSUF>", `</pIBSUF>${groups("0.1000")}`)
    .replace("</pIBSMun>", `</pIBSMun>${groups("0.0000")}`)
    .replace("</pCBS>", `</pCBS>${groups("0.9000")}`);

export const withGroup = (cst: string, cClassTrib: string, inner: string): NfeOptions => ({
  cst,
  cClassTrib,
  inner,
  total: DEFAULT_TOTAL,
});

export const nfe =
  (options: NfeOptions): Scenario =>
  (date) =>
    buildNfe({ ...options, issuedAt: date === null ? null : `${date}T12:00:00-03:00` });

/** Nota sem o grupo IBSCBS no item e no total. */
export const nfeWithoutGroup =
  ({ cfop = "5102", ...options }: Partial<NfeScenarioOptions> = {}): Scenario =>
  (date) =>
    nfe({ ...TAXED, ...options })(date)
      .replace(/<IBSCBS>.*<\/IBSCBS>/, "")
      .replace(EMPTY_TOTAL, "")
      .replace("<CFOP>5102", `<CFOP>${cfop}`);
