/**
 * Monta uma NFS-e nacional sintética, com dados fictícios, nos leiautes 1.01 e 1.02. A nota padrão é
 * de consultoria (17.01), do regime regular, com serviço de R$ 1.000,00, ISS de R$ 50,00, PIS de
 * R$ 16,50 e COFINS de R$ 76,00: a base do IBS e da CBS é de R$ 857,50.
 */
export interface NfseSliceOptions {
  readonly rate?: string;
  /** Percentual de redução; null omite a tag. */
  readonly reduction?: string | null;
  readonly effective?: string;
  readonly value?: string;
  readonly deferral?: string;
}

export interface NfseOptions {
  readonly layout?: "1.01" | "1.02";
  /** Conteúdo do atributo versao, quando diferente do leiaute. */
  readonly version?: string | null;
  readonly environment?: string;
  readonly emissionType?: string;
  readonly statusCode?: string;
  readonly issuerRole?: string;
  readonly simplesOption?: string | null;
  readonly purpose?: string | null;
  readonly competence?: string | null;
  readonly issuedAt?: string;
  readonly serviceCode?: string;
  /** NBS com nove dígitos; sem valor, a nota sai sem a tag. */
  readonly nbs?: string;
  readonly issuerName?: string;
  readonly intermediary?: boolean;
  readonly cst?: string | null;
  readonly cClassTrib?: string | null;
  /** false omite o grupo declarado pelo emitente (infDPS/IBSCBS). */
  readonly declared?: boolean;
  /** false omite o grupo calculado (infNFSe/IBSCBS). */
  readonly calculated?: boolean;
  /** false omite base, alíquotas e valores do grupo calculado, como o leiaute 1.02 admite. */
  readonly withTaxes?: boolean;
  readonly service?: string;
  readonly unconditionalDiscount?: string;
  /** ISS da nota; null omite a tag. */
  readonly iss?: string | null;
  readonly issTaxationType?: string;
  /** Conteúdo de tribFed/piscofins; null omite o grupo. */
  readonly pisCofins?: string | null;
  readonly net?: string;
  readonly total?: string;
  readonly base?: string;
  readonly uf?: NfseSliceOptions;
  readonly mun?: NfseSliceOptions;
  readonly cbs?: NfseSliceOptions;
  readonly ibsTotal?: string;
  /** Conteúdo extra em cada ponto do XML. */
  readonly extra?: {
    /** Em infDPS/IBSCBS, antes de valores (depois dos campos obrigatórios). */
    readonly declared?: string;
    /** Em infDPS/IBSCBS/valores, antes de trib. */
    readonly declaredValues?: string;
    /** No fim de infDPS/IBSCBS/valores/trib/gIBSCBS. */
    readonly declaredGroup?: string;
    /** Em infDPS/valores, depois dos descontos (vDedRed ou vAjusteBC). */
    readonly adjustment?: string;
    /** Em infNFSe/IBSCBS, antes de valores. */
    readonly calculated?: string;
    /** Em infNFSe/IBSCBS/valores, depois de vBC. */
    readonly calculatedValues?: string;
    /** No fim de infNFSe/IBSCBS/totCIBS. */
    readonly totals?: string;
  };
}

/** PIS e COFINS da apuração própria, sem retenção. */
export const DEFAULT_PIS_COFINS =
  "<CST>01</CST><vBCPisCofins>1000.00</vBCPisCofins><pAliqPis>1.65</pAliqPis>" +
  "<pAliqCofins>7.60</pAliqCofins><vPis>16.50</vPis><vCofins>76.00</vCofins>" +
  "<tpRetPisCofins>0</tpRetPisCofins>";

const tag = (name: string, value: string | null | undefined): string =>
  value === null || value === undefined ? "" : `<${name}>${value}</${name}>`;

const orDefault = (value: string | null | undefined, fallback: string): string | null =>
  value === undefined ? fallback : value;

const CNPJ = "00000000000191";
const CITY = "5103403";

function buildCalculated(options: NfseOptions): string {
  if (options.calculated === false) {
    return "";
  }
  const { uf = {}, mun = {}, cbs = {}, extra = {} } = options;
  const ufValue = uf.value ?? "0.86";
  const rates = (name: string, suffix: string, slice: NfseSliceOptions, rate: string): string => {
    const nominal = slice.rate ?? rate;
    return tag(
      name,
      tag(suffix === "CBS" ? "pCBS" : `pIBS${suffix}`, nominal) +
        tag(`pRedAliq${suffix}`, slice.reduction) +
        tag(`pAliqEfet${suffix}`, slice.effective ?? nominal),
    );
  };
  const values =
    options.withTaxes === false
      ? ""
      : tag(
          "valores",
          tag("vBC", options.base ?? "857.50") +
            (extra.calculatedValues ?? "") +
            rates("uf", "UF", uf, "0.10") +
            rates("mun", "Mun", mun, "0.00") +
            rates("fed", "CBS", cbs, "0.90"),
        );
  const amounts =
    options.withTaxes === false
      ? ""
      : tag(
          "gIBS",
          tag("vIBSTot", options.ibsTotal ?? ufValue) +
            tag("gIBSUFTot", tag("vDifUF", uf.deferral) + tag("vIBSUF", ufValue)) +
            tag("gIBSMunTot", tag("vDifMun", mun.deferral) + tag("vIBSMun", mun.value ?? "0.00")),
        ) + tag("gCBS", tag("vDifCBS", cbs.deferral) + tag("vCBS", cbs.value ?? "7.72"));
  return tag(
    "IBSCBS",
    `<cLocalidadeIncid>${CITY}</cLocalidadeIncid><xLocalidadeIncid>Cuiabá</xLocalidadeIncid>` +
      (extra.calculated ?? "") +
      values +
      tag(
        "totCIBS",
        tag("vTotNF", options.total ?? options.net ?? "1000.00") + amounts + (extra.totals ?? ""),
      ),
  );
}

function buildDeclared(options: NfseOptions, isLayout101: boolean): string {
  if (options.declared === false) {
    return "";
  }
  const { extra = {} } = options;
  const codes =
    tag("CST", orDefault(options.cst, "000")) +
    tag("cClassTrib", orDefault(options.cClassTrib, "000001"));
  const group = extra.declaredGroup ?? "";
  const trib = isLayout101
    ? tag("gIBSCBS", codes + group)
    : codes + (group === "" ? "" : tag("gIBSCBS", group));
  return tag(
    "IBSCBS",
    (isLayout101 ? tag("finNFSe", orDefault(options.purpose, "0")) : "") +
      "<indFinal>0</indFinal><cIndOp>100301</cIndOp>" +
      (extra.declared ?? "") +
      (isLayout101 ? "<indDest>0</indDest>" : "") +
      tag("valores", (extra.declaredValues ?? "") + tag("trib", trib)),
  );
}

export function buildNfse(options: NfseOptions = {}): string {
  const layout = options.layout ?? "1.02";
  const isLayout101 = layout === "1.01";
  const version = options.version === undefined ? layout : options.version;
  const versionAttribute = version === null ? "" : ` versao="${version}"`;
  const service = options.service ?? "1000.00";
  const iss = orDefault(options.iss, "50.00");
  const pisCofins = orDefault(options.pisCofins, DEFAULT_PIS_COFINS);
  const id = `${CITY}12${CNPJ}0000000000001261200001234567890`;
  const calculated = buildCalculated(options);

  return (
    `<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse"${versionAttribute}><infNFSe Id="NFS${id.slice(0, 50)}">` +
    "<xLocEmi>Cuiabá</xLocEmi><xLocPrestacao>Cuiabá</xLocPrestacao><nNFSe>1</nNFSe>" +
    `<cLocIncid>${CITY}</cLocIncid><xLocIncid>Cuiabá</xLocIncid>` +
    "<xTribNac>Serviço sintético para teste</xTribNac><verAplic>SINTETICO</verAplic><ambGer>2</ambGer>" +
    `<tpEmis>${options.emissionType ?? "1"}</tpEmis><cStat>${options.statusCode ?? "100"}</cStat>` +
    "<dhProc>2026-12-15T10:35:00-04:00</dhProc><nDFSe>1</nDFSe>" +
    `<emit><CNPJ>${CNPJ}</CNPJ><xNome>${options.issuerName ?? "PRESTADOR SINTETICO MODELO LTDA"}</xNome>` +
    `<enderNac><xLgr>Rua Sintética</xLgr><nro>1</nro><xBairro>Centro</xBairro><cMun>${CITY}</cMun><UF>MT</UF><CEP>78000000</CEP></enderNac></emit>` +
    `<valores>${iss === null ? "" : `<vBC>${service}</vBC><pAliqAplic>5.00</pAliqAplic><vISSQN>${iss}</vISSQN>`}` +
    `<vLiq>${options.net ?? "1000.00"}</vLiq></valores>` +
    calculated +
    `<DPS${versionAttribute}><infDPS Id="DPS${CITY}2${CNPJ}00001000000000000001">` +
    `<tpAmb>${options.environment ?? "1"}</tpAmb><dhEmi>${options.issuedAt ?? "2026-12-15T10:30:00-04:00"}</dhEmi>` +
    "<verAplic>SINTETICO</verAplic><serie>1</serie><nDPS>1</nDPS>" +
    tag("dCompet", orDefault(options.competence, "2026-12-15")) +
    `<tpEmit>${options.issuerRole ?? "1"}</tpEmit>` +
    (isLayout101 ? "" : tag("finNFSe", orDefault(options.purpose, "0"))) +
    `<cLocEmi>${CITY}</cLocEmi><prest><CNPJ>${CNPJ}</CNPJ><regTrib>` +
    tag("opSimpNac", orDefault(options.simplesOption, "1")) +
    "<regEspTrib>0</regEspTrib></regTrib></prest>" +
    "<toma><CNPJ>00000000000272</CNPJ><xNome>TOMADOR SINTETICO LTDA</xNome></toma>" +
    (isLayout101 ? "" : "<indDest>0</indDest>") +
    (options.intermediary === true
      ? "<interm><CNPJ>00000000000353</CNPJ><xNome>INTERMEDIARIO SINTETICO LTDA</xNome></interm>"
      : "") +
    `<serv><locPrest><cLocPrestacao>${CITY}</cLocPrestacao></locPrest><cServ>` +
    `<cTribNac>${options.serviceCode ?? "170101"}</cTribNac><xDescServ>Serviço sintético</xDescServ>${tag("cNBS", options.nbs)}</cServ></serv>` +
    `<valores><vServPrest><vServ>${service}</vServ></vServPrest>` +
    (options.unconditionalDiscount !== undefined
      ? `<vDescCondIncond><vDescIncond>${options.unconditionalDiscount}</vDescIncond></vDescCondIncond>`
      : "") +
    (options.extra?.adjustment ?? "") +
    `<trib><tribMun><tribISSQN>${options.issTaxationType ?? "1"}</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun>` +
    (pisCofins === null ? "" : `<tribFed><piscofins>${pisCofins}</piscofins></tribFed>`) +
    "<totTrib><indTotTrib>0</indTotTrib></totTrib></trib></valores>" +
    buildDeclared(options, isLayout101) +
    "</infDPS></DPS></infNFSe></NFSe>"
  );
}

/** Valores de uma nota com redução, sobre a base de R$ 857,50. */
export const REDUCED_60: Pick<NfseOptions, "cst" | "cClassTrib" | "uf" | "mun" | "cbs"> = {
  cst: "200",
  cClassTrib: "200028",
  uf: { reduction: "60.00", effective: "0.04", value: "0.34" },
  mun: { reduction: "60.00", effective: "0.00" },
  cbs: { reduction: "60.00", effective: "0.36", value: "3.09" },
};
