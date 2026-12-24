/** Monta uma NF-e sintética de um item, com emitente e dados fictícios, para testes de regra. */
export interface NfeOptions {
  readonly cst: string;
  readonly cClassTrib: string;
  /** Conteúdo de <IBSCBS> depois de cClassTrib. */
  readonly inner?: string;
  /** Conteúdo de <total>. */
  readonly total?: string;
  /** Conteúdo de <dhEmi>; null remove a tag. */
  readonly issuedAt?: string | null;
  /** Conteúdo extra de <ide>, inclusive finNFe (padrão: finNFe=1). */
  readonly ide?: string;
  /** Conteúdo de <emit> (padrão: CRT=3). */
  readonly emit?: string;
  /** Conteúdo extra de <prod>, depois do CFOP. */
  readonly prod?: string;
}

export interface SimplesTaxesOptions {
  readonly ibsRate?: string;
  /** null remove gIBSSN. */
  readonly ibsValue?: string | null;
  readonly cbsRate?: string;
  readonly cbsValue?: string;
}

export interface GIbsCbsOptions {
  readonly ibsUfRate?: string;
  readonly ibsUfValue?: string;
  readonly ibsMunRate?: string;
  readonly ibsMunValue?: string;
  readonly ibsValue?: string;
  readonly cbsRate?: string;
  readonly cbsValue?: string;
  /** Conteúdo extra no fim de <gIBSCBS>. */
  readonly extra?: string;
}

export const EMPTY_TOTAL = "<IBSCBSTot/>";

/** Grupo gIBSCBS com base de R$ 1.000,00 e, por padrão, as alíquotas de 2026. */
export function buildGIbsCbs(options: GIbsCbsOptions = {}): string {
  const ufValue = options.ibsUfValue ?? "1.00";
  return (
    "<gIBSCBS><vBC>1000.00</vBC>" +
    `<gIBSUF><pIBSUF>${options.ibsUfRate ?? "0.1000"}</pIBSUF><vIBSUF>${ufValue}</vIBSUF></gIBSUF>` +
    `<gIBSMun><pIBSMun>${options.ibsMunRate ?? "0.0000"}</pIBSMun><vIBSMun>${options.ibsMunValue ?? "0.00"}</vIBSMun></gIBSMun>` +
    `<vIBS>${options.ibsValue ?? ufValue}</vIBS>` +
    `<gCBS><pCBS>${options.cbsRate ?? "0.9000"}</pCBS><vCBS>${options.cbsValue ?? "9.00"}</vCBS></gCBS>` +
    `${options.extra ?? ""}</gIBSCBS>`
  );
}

/** Grupo gTribSN do item. Percentuais fictícios: o núcleo não os confere. */
export function buildGTribSn(options: SimplesTaxesOptions = {}): string {
  const ibsValue = options.ibsValue === undefined ? "0.10" : options.ibsValue;
  const ibs =
    ibsValue === null
      ? ""
      : `<gIBSSN><pIBSSN>${options.ibsRate ?? "0.0100"}</pIBSSN><vIBSSN>${ibsValue}</vIBSSN></gIBSSN>`;
  return (
    `<gTribSN>${ibs}<gCBSSN><pCBSSN>${options.cbsRate ?? "0.6000"}</pCBSSN>` +
    `<vCBSSN>${options.cbsValue ?? "6.00"}</vCBSSN></gCBSSN></gTribSN>`
  );
}

/** Totais do Simples; sem opções, correspondem a um item de buildGTribSn(). */
export function buildSimplesTotal(ibs = "0.10", cbs = "6.00"): string {
  return `<gTribSN><vIBSSN>${ibs}</vIBSSN><vCBSSN>${cbs}</vCBSSN></gTribSN>`;
}

/** Totais que correspondem a buildGIbsCbs() sem opções. */
export const DEFAULT_TOTAL =
  "<IBSCBSTot><vBCIBSCBS>1000.00</vBCIBSCBS>" +
  "<gIBS><gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>1.00</vIBSUF></gIBSUF>" +
  "<gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>0.00</vIBSMun></gIBSMun>" +
  "<vIBS>1.00</vIBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gIBS>" +
  "<gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>9.00</vCBS>" +
  "<vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gCBS></IBSCBSTot>";

export function buildNfe(options: NfeOptions): string {
  const issuedAt = options.issuedAt === undefined ? "2026-12-15T12:00:00-04:00" : options.issuedAt;
  const dhEmi = issuedAt === null ? "" : `<dhEmi>${issuedAt}</dhEmi>`;
  return (
    '<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00">' +
    `<ide><mod>55</mod>${dhEmi}${options.ide ?? "<finNFe>1</finNFe>"}</ide>` +
    `<emit>${options.emit ?? "<CRT>3</CRT>"}</emit>` +
    '<det nItem="1"><prod><CFOP>5102</CFOP>' +
    `${options.prod ?? ""}</prod><imposto><IBSCBS>` +
    `<CST>${options.cst}</CST><cClassTrib>${options.cClassTrib}</cClassTrib>${options.inner ?? ""}` +
    `</IBSCBS></imposto></det><total>${options.total ?? EMPTY_TOTAL}</total></infNFe></NFe>`
  );
}
