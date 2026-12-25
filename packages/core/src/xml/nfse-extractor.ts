import { toCalendarDate } from "../calendar-date.js";
import { XmlParseError } from "../errors.js";
import { parseMoneyToCents, parseRateToScale4 } from "../money.js";
import type {
  ParseOptions,
  ParsedNfeIssuer,
  ParsedNfse,
  ParsedNfseAmounts,
  ParsedNfseContent,
  ParsedNfseDeclaration,
  ParsedNfsePisCofins,
  ParsedNfseTaxSlice,
  ParsedNfseTaxes,
} from "../types.js";
import {
  extractIssuedDate,
  findUniqueChild,
  getOptionalText,
  requireText,
  requireUniqueChild,
} from "./nodes.js";
import {
  NFSE_MAX_NAME_LENGTH,
  limitName,
  readCnpj,
  readCpf,
  readDpsSeries,
  readNbsCode,
  readNfseAccessKey,
  readNfseNumber,
} from "./official-format.js";
import { parseXmlStrict } from "./parser.js";
import type { XmlElementNode } from "./parser.js";

const CALCULATED = "infNFSe/IBSCBS";
const DPS = "infNFSe/DPS/infDPS";
const DECLARED = `${DPS}/IBSCBS`;

/**
 * Filhos previstos nos esquemas oficiais 1.01 e 1.02 (tiposComplexos_v1.01.xsd e _v1.02.xsd), por
 * caminho. O que só existe em um deles é aceito nos dois: a diferença não muda a conferência.
 */
const SCHEMA_CHILDREN: Readonly<Record<string, readonly string[]>> = {
  [CALCULATED]: ["cLocalidadeIncid", "xLocalidadeIncid", "pRedutor", "valores", "totCIBS"],
  [`${CALCULATED}/valores`]: [
    "vBC",
    "vCalcReeRepRes",
    "vCalcAjusteBCLocImoveis",
    "vCalcAjusteBCIBSCBS",
    "uf",
    "mun",
    "fed",
  ],
  [`${CALCULATED}/valores/uf`]: ["pIBSUF", "pRedAliqUF", "pAliqEfetUF"],
  [`${CALCULATED}/valores/mun`]: ["pIBSMun", "pRedAliqMun", "pAliqEfetMun"],
  [`${CALCULATED}/valores/fed`]: ["pCBS", "pRedAliqCBS", "pAliqEfetCBS"],
  [`${CALCULATED}/totCIBS`]: ["vTotNF", "gIBS", "gCBS", "gTribRegular", "gTribCompraGov"],
  [`${CALCULATED}/totCIBS/gIBS`]: ["vIBSTot", "gIBSCredPres", "gIBSUFTot", "gIBSMunTot"],
  [`${CALCULATED}/totCIBS/gIBS/gIBSUFTot`]: ["vDifUF", "vIBSUF"],
  [`${CALCULATED}/totCIBS/gIBS/gIBSMunTot`]: ["vDifMun", "vIBSMun"],
  [`${CALCULATED}/totCIBS/gCBS`]: ["gCBSCredPres", "vDifCBS", "vCBS"],
  [DECLARED]: [
    "finNFSe",
    "indFinal",
    "cIndOp",
    "tpOper",
    "gRefNFSe",
    "tpEnteGov",
    "indDest",
    "dest",
    "imovel",
    "bensMoveis",
    "condominios",
    "valores",
  ],
  [`${DECLARED}/valores`]: ["gReeRepRes", "trib"],
  [`${DECLARED}/valores/trib`]: ["CST", "cClassTrib", "gIBSCBS"],
  [`${DECLARED}/valores/trib/gIBSCBS`]: [
    "CST",
    "cClassTrib",
    "cCredPres",
    "gTribRegular",
    "gDif",
  ],
};

function collectUnrecognizedTags(node: XmlElementNode | null, path: string): readonly string[] {
  const known = SCHEMA_CHILDREN[path];
  if (node === null || known === undefined) {
    return [];
  }
  return node.children.flatMap((child) =>
    known.includes(child.name)
      ? collectUnrecognizedTags(child, `${path}/${child.name}`)
      : [`${path}/${child.name}`],
  );
}

/** Segue um caminho de filhos únicos; null quando algum deles falta. */
function findPath(
  parent: XmlElementNode | null,
  names: readonly string[],
  context: string,
): XmlElementNode | null {
  let node = parent;
  let path = context;
  for (const name of names) {
    if (node === null) {
      return null;
    }
    node = findUniqueChild(node, name, path);
    path = `${path}/${name}`;
  }
  return node;
}

function readText(node: XmlElementNode | null, name: string, context: string): string | null {
  return node === null ? null : getOptionalText(node, name, context);
}

/** Lê um campo que mudou de lugar entre os leiautes. Informado nos dois lugares, é duplicata. */
function readMovedText(
  name: string,
  places: readonly { readonly node: XmlElementNode | null; readonly context: string }[],
): string | null {
  const values = places
    .map(({ node, context }) => readText(node, name, context))
    .filter((value) => value !== null);
  if (values.length > 1) {
    throw new XmlParseError(
      "XML_DUPLICATE_TAG",
      `Tag <${name}> informada em mais de um lugar: ${places.map(({ context }) => context).join(" e ")}.`,
    );
  }
  return values[0] ?? null;
}

function readCents(node: XmlElementNode | null, name: string, context: string): number | null {
  const raw = readText(node, name, context);
  return raw === null ? null : parseMoneyToCents(raw, `${context}/${name}`);
}

function requireCents(node: XmlElementNode, name: string, context: string): number {
  return parseMoneyToCents(requireText(node, name, context), `${context}/${name}`);
}

function requireRate(node: XmlElementNode, name: string, context: string): number {
  return parseRateToScale4(requireText(node, name, context), `${context}/${name}`);
}

const SLICE_TAGS = {
  ibsUf: {
    rates: "uf",
    nominal: "pIBSUF",
    reduction: "pRedAliqUF",
    effective: "pAliqEfetUF",
    amounts: ["gIBS", "gIBSUFTot"],
    deferral: "vDifUF",
    value: "vIBSUF",
  },
  ibsMun: {
    rates: "mun",
    nominal: "pIBSMun",
    reduction: "pRedAliqMun",
    effective: "pAliqEfetMun",
    amounts: ["gIBS", "gIBSMunTot"],
    deferral: "vDifMun",
    value: "vIBSMun",
  },
  cbs: {
    rates: "fed",
    nominal: "pCBS",
    reduction: "pRedAliqCBS",
    effective: "pAliqEfetCBS",
    amounts: ["gCBS"],
    deferral: "vDifCBS",
    value: "vCBS",
  },
} as const;

function extractTaxSlice(
  valores: XmlElementNode,
  totals: XmlElementNode,
  tags: (typeof SLICE_TAGS)[keyof typeof SLICE_TAGS],
): ParsedNfseTaxSlice {
  const ratesContext = `${CALCULATED}/valores/${tags.rates}`;
  const rates = requireUniqueChild(valores, tags.rates, `${CALCULATED}/valores`);
  let amounts = totals;
  let amountsContext = `${CALCULATED}/totCIBS`;
  for (const name of tags.amounts) {
    amounts = requireUniqueChild(amounts, name, amountsContext);
    amountsContext = `${amountsContext}/${name}`;
  }
  const reduction = readText(rates, tags.reduction, ratesContext);
  return {
    nominalRateScale4: requireRate(rates, tags.nominal, ratesContext),
    reductionRateScale4:
      reduction === null ? null : parseRateToScale4(reduction, `${ratesContext}/${tags.reduction}`),
    effectiveRateScale4: requireRate(rates, tags.effective, ratesContext),
    deferralCents: readCents(amounts, tags.deferral, amountsContext) ?? 0,
    valueCents: requireCents(amounts, tags.value, amountsContext),
  };
}

/** No leiaute 1.02, base, alíquotas e valores são opcionais: sem algum deles, não há o que calcular. */
function extractTaxes(
  valores: XmlElementNode | null,
  totals: XmlElementNode | null,
): ParsedNfseTaxes | null {
  const totalsContext = `${CALCULATED}/totCIBS`;
  const baseCents = readCents(valores, "vBC", `${CALCULATED}/valores`);
  const gIbs = findPath(totals, ["gIBS"], totalsContext);
  const gCbs = findPath(totals, ["gCBS"], totalsContext);
  if (valores === null || totals === null || baseCents === null || !gIbs || !gCbs) {
    return null;
  }
  return {
    baseCents,
    ibsUf: extractTaxSlice(valores, totals, SLICE_TAGS.ibsUf),
    ibsMun: extractTaxSlice(valores, totals, SLICE_TAGS.ibsMun),
    cbs: extractTaxSlice(valores, totals, SLICE_TAGS.cbs),
    ibsTotalCents: requireCents(gIbs, "vIBSTot", `${totalsContext}/gIBS`),
  };
}

function extractDeclaration(ibsCbs: XmlElementNode | null): ParsedNfseDeclaration | null {
  if (ibsCbs === null) {
    return null;
  }
  const tribContext = `${DECLARED}/valores/trib`;
  const groupContext = `${tribContext}/gIBSCBS`;
  const trib = findPath(ibsCbs, ["valores", "trib"], DECLARED);
  const group = findPath(trib, ["gIBSCBS"], tribContext);
  // CST e cClassTrib ficam em trib no leiaute 1.02 e em trib/gIBSCBS no 1.01.
  const places = [
    { node: trib, context: tribContext },
    { node: group, context: groupContext },
  ];
  return {
    cst: readMovedText("CST", places),
    cClassTrib: readMovedText("cClassTrib", places),
    hasDeferral: findPath(group, ["gDif"], groupContext) !== null,
    hasRegularTaxation: findPath(group, ["gTribRegular"], groupContext) !== null,
    hasFreeTradeZoneFlag: readText(ibsCbs, "indZFMALC", DECLARED) !== null,
  };
}

function extractPisCofins(tribFed: XmlElementNode | null): ParsedNfsePisCofins | null {
  const context = `${DPS}/valores/trib/tribFed/piscofins`;
  const node = findPath(tribFed, ["piscofins"], `${DPS}/valores/trib/tribFed`);
  return node === null
    ? null
    : {
        cst: readText(node, "CST", context),
        pisCents: readCents(node, "vPis", context),
        cofinsCents: readCents(node, "vCofins", context),
        retentionType: readText(node, "tpRetPisCofins", context),
      };
}

function extractAmounts(
  infNfse: XmlElementNode,
  infDps: XmlElementNode,
  declared: XmlElementNode | null,
  calculatedValues: XmlElementNode | null,
): ParsedNfseAmounts {
  const noteContext = "infNFSe/valores";
  const noteValues = requireUniqueChild(infNfse, "valores", "infNFSe");
  const context = `${DPS}/valores`;
  const values = requireUniqueChild(infDps, "valores", DPS);
  const service = requireUniqueChild(values, "vServPrest", context);
  const discounts = findPath(values, ["vDescCondIncond"], context);
  const trib = findPath(values, ["trib"], context);

  const adjustmentGroups = [
    findPath(values, ["vDedRed"], context),
    findPath(values, ["vAjusteBC"], context),
    findPath(declared, ["valores", "gReeRepRes"], DECLARED),
  ];
  const adjustmentCents = [
    ...["vCalcDR", "vCalcAjusteBCISSQN"].map((name) => readCents(noteValues, name, noteContext)),
    ...["vCalcReeRepRes", "vCalcAjusteBCLocImoveis", "vCalcAjusteBCIBSCBS"].map((name) =>
      readCents(calculatedValues, name, `${CALCULATED}/valores`),
    ),
  ];

  return {
    serviceCents: requireCents(service, "vServ", `${context}/vServPrest`),
    unconditionalDiscountCents:
      readCents(discounts, "vDescIncond", `${context}/vDescCondIncond`) ?? 0,
    issCents: readCents(noteValues, "vISSQN", noteContext),
    issTaxationType: readText(
      findPath(trib, ["tribMun"], `${context}/trib`),
      "tribISSQN",
      `${context}/trib/tribMun`,
    ),
    pisCofins: extractPisCofins(findPath(trib, ["tribFed"], `${context}/trib`)),
    hasBaseAdjustment:
      adjustmentGroups.some((group) => group !== null) ||
      adjustmentCents.some((cents) => cents !== null && cents > 0),
    netCents: requireCents(noteValues, "vLiq", noteContext),
  };
}

function extractContent(
  infNfse: XmlElementNode,
  infDps: XmlElementNode,
  declared: XmlElementNode | null,
  calculated: XmlElementNode | null,
): ParsedNfseContent {
  const valores = findPath(calculated, ["valores"], CALCULATED);
  // totCIBS e vTotNF são obrigatórios nos dois leiautes sempre que há grupo calculado.
  const totals =
    calculated === null ? null : requireUniqueChild(calculated, "totCIBS", CALCULATED);
  const totalsContext = `${CALCULATED}/totCIBS`;
  const gIbs = findPath(totals, ["gIBS"], totalsContext);
  const gCbs = findPath(totals, ["gCBS"], totalsContext);
  const taxes = extractTaxes(valores, totals);
  const declaredGroup = findPath(declared, ["valores", "trib", "gIBSCBS"], DECLARED);
  const unrecognizedTags = [
    ...collectUnrecognizedTags(calculated, CALCULATED),
    ...collectUnrecognizedTags(declared, DECLARED),
  ];
  return {
    declaration: extractDeclaration(declared),
    hasCalculatedGroup: calculated !== null,
    taxes,
    hasIncompleteTaxes:
      taxes === null && [valores, gIbs, gCbs].some((group) => group !== null),
    hasPresumedCredit:
      readText(declaredGroup, "cCredPres", `${DECLARED}/valores/trib/gIBSCBS`) !== null ||
      findPath(gIbs, ["gIBSCredPres"], `${totalsContext}/gIBS`) !== null ||
      findPath(gCbs, ["gCBSCredPres"], `${totalsContext}/gCBS`) !== null,
    totalCents: totals === null ? null : requireCents(totals, "vTotNF", totalsContext),
    amounts: extractAmounts(infNfse, infDps, declared, valores),
    unrecognizedTags: [...new Set(unrecognizedTags)],
  };
}

function extractIssuer(infNfse: XmlElementNode): ParsedNfeIssuer | null {
  const context = "infNFSe/emit";
  const emit = findUniqueChild(infNfse, "emit", "infNFSe");
  if (emit === null) {
    return null;
  }
  const cnpj = getOptionalText(emit, "CNPJ", context);
  const cpf = getOptionalText(emit, "CPF", context);
  if (cnpj !== null && cpf !== null) {
    throw new XmlParseError(
      "XML_DUPLICATE_TAG",
      `Tags mutuamente exclusivas <CNPJ> e <CPF> presentes em ${context}.`,
    );
  }
  const validCnpj = readCnpj(cnpj);
  const validCpf = readCpf(cpf);
  return {
    taxId: validCnpj ?? validCpf,
    taxIdType: validCnpj !== null ? "CNPJ" : validCpf !== null ? "CPF" : null,
    name: limitName(getOptionalText(emit, "xNome", context), NFSE_MAX_NAME_LENGTH),
  };
}

function readLayout(root: XmlElementNode): ParsedNfse["layout"] {
  const version = root.attributes.get("versao");
  return version === "1.01" || version === "1.02" ? version : null;
}

/**
 * NFS-e do padrão nacional: raiz NFSe com infNFSe. Os formatos próprios de prefeitura usam outros
 * nomes (Nfse, CompNfse), e as tags XML diferenciam maiúsculas.
 */
export function isNationalNfse(root: XmlElementNode): boolean {
  return root.name === "NFSe" && root.children.some(({ name }) => name === "infNFSe");
}

/** Extrai a NFS-e nacional de um XML já lido por parseXmlStrict. */
export function extractNfse(root: XmlElementNode): ParsedNfse {
  const infNfse = requireUniqueChild(root, "infNFSe", "NFSe");
  const dps = requireUniqueChild(infNfse, "DPS", "infNFSe");
  const infDps = requireUniqueChild(dps, "infDPS", "infNFSe/DPS");
  const declared = findUniqueChild(infDps, "IBSCBS", DPS);
  const calculated = findUniqueChild(infNfse, "IBSCBS", "infNFSe");
  const layout = readLayout(root);
  const calculatedTotals = findPath(calculated, ["totCIBS"], CALCULATED);
  const service = findPath(infDps, ["serv", "cServ"], DPS);
  const serviceContext = `${DPS}/serv/cServ`;

  return {
    document: {
      documentType: "NFS-e",
      model: "",
      accessKey: readNfseAccessKey(infNfse.attributes.get("Id") ?? null),
      number: readNfseNumber(getOptionalText(infNfse, "nNFSe", "infNFSe")),
      series: readDpsSeries(getOptionalText(infDps, "serie", DPS)),
      issuedAt: extractIssuedDate(getOptionalText(infDps, "dhEmi", DPS)),
      competenceDate: toCalendarDate(getOptionalText(infDps, "dCompet", DPS)),
      environmentType: getOptionalText(infDps, "tpAmb", DPS),
      issuer: extractIssuer(infNfse),
      govPurchase: null,
    },
    layout,
    emissionType: getOptionalText(infNfse, "tpEmis", "infNFSe"),
    statusCode: getOptionalText(infNfse, "cStat", "infNFSe"),
    issuerRole: getOptionalText(infDps, "tpEmit", DPS),
    simplesOption: readText(
      findPath(infDps, ["prest", "regTrib"], DPS),
      "opSimpNac",
      `${DPS}/prest/regTrib`,
    ),
    // finNFSe fica em infDPS no leiaute 1.02 e em infDPS/IBSCBS no 1.01.
    purpose: readMovedText("finNFSe", [
      { node: infDps, context: DPS },
      { node: declared, context: DECLARED },
    ]),
    serviceCode: readText(service, "cTribNac", serviceContext),
    nbsCode: readNbsCode(readText(service, "cNBS", serviceContext)),
    hasIntermediary: findUniqueChild(infDps, "interm", DPS) !== null,
    isGovPurchase:
      readText(declared, "tpEnteGov", DECLARED) !== null ||
      readText(calculated, "pRedutor", CALCULATED) !== null ||
      findPath(calculatedTotals, ["gTribCompraGov"], `${CALCULATED}/totCIBS`) !== null,
    content: layout === null ? null : extractContent(infNfse, infDps, declared, calculated),
  };
}

/** Faz o parse seguro do XML de uma NFS-e do padrão nacional (raiz `<NFSe>`). */
export function parseNfseXml(xmlInput: string, options: ParseOptions = {}): ParsedNfse {
  const root = parseXmlStrict(xmlInput, options);
  if (!isNationalNfse(root)) {
    throw new XmlParseError(
      "XML_NOT_NFSE",
      "Este arquivo não é uma NFS-e do padrão nacional (raiz NFSe com infNFSe).",
    );
  }
  return extractNfse(root);
}
