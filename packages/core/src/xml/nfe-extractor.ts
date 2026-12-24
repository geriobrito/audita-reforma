import { XmlParseError } from "../errors.js";
import { parseMoneyToCents, parseRateToScale4 } from "../money.js";
import type {
  ParseOptions,
  ParsedCredPresOper,
  ParsedCreditReversal,
  ParsedDeferral,
  ParsedGovPurchase,
  ParsedIbsCbsDetails,
  ParsedIbsCbsGroup,
  ParsedIbsCbsTotals,
  ParsedIbsTotSlice,
  ParsedNfe,
  ParsedNfeIssuer,
  ParsedNfeItem,
  ParsedPresumedCreditSlice,
  ParsedReduction,
  ParsedSimplesTaxSlice,
  ParsedSimplesTaxes,
  ParsedSimplesTotals,
  ParsedTaxRefund,
  ParsedTaxSlice,
  SpecialIbsCbsGroup,
} from "../types.js";
import {
  limitName,
  readAccessKey,
  readCnpj,
  readCpf,
  readInvoiceNumber,
  readSeries,
} from "./official-format.js";
import {
  extractIssuedDate,
  findAllChildren,
  findUniqueChild,
  getOptionalText,
  requireText,
  requireUniqueChild,
} from "./nodes.js";
import { describeOtherDocument, describeOtherModel } from "./other-document.js";
import { parseXmlStrict } from "./parser.js";
import type { XmlElementNode } from "./parser.js";

/** Filhos previstos no esquema oficial (PL_010i v1.03, DFeTiposBasicos_v1.00.xsd). */
const SCHEMA_CHILDREN = {
  IBSCBS: [
    "CST",
    "cClassTrib",
    "indDoacao",
    "gIBSCBS",
    "gIBSCBSMono",
    "gTransfCred",
    "gAjusteCompet",
    "gTribSN",
    "gEstornoCred",
    "gCredPresOper",
    "gCredPresIBSZFM",
  ],
  gIBSCBS: [
    "vBC",
    "gRedBC",
    "gIBSUF",
    "gIBSMun",
    "vIBS",
    "gCBS",
    "gTribRegular",
    "gTribCompraGov",
  ],
  gIBSUF: ["pIBSUF", "gDif", "gDevTrib", "gRed", "vIBSUF"],
  gIBSMun: ["pIBSMun", "gDif", "gDevTrib", "gRed", "vIBSMun"],
  gCBS: ["pCBS", "indTransicao408", "gDif", "gDevTrib", "gRed", "gALCZFMCBS", "vCBS"],
  IBSCBSTot: ["vBCIBSCBS", "gIBS", "gCBS", "gMono", "gEstornoCred", "gTribSN"],
} as const satisfies Record<string, readonly string[]>;

function findUnrecognizedTags(
  node: XmlElementNode,
  schemaName: keyof typeof SCHEMA_CHILDREN,
  pathPrefix = "",
): readonly string[] {
  const known: readonly string[] = SCHEMA_CHILDREN[schemaName];
  const unrecognized = node.children
    .filter((child) => !known.includes(child.name))
    .map((child) => `${pathPrefix}${child.name}`);
  return [...new Set(unrecognized)];
}

function extractReduction(parent: XmlElementNode, context: string): ParsedReduction | null {
  const gRed = findUniqueChild(parent, "gRed", context);
  if (!gRed) {
    return null;
  }
  const subCtx = `${context}/gRed`;
  return {
    reductionRateScale4: parseRateToScale4(requireText(gRed, "pRedAliq", subCtx), `${subCtx}/pRedAliq`),
    effectiveRateScale4: parseRateToScale4(requireText(gRed, "pAliqEfet", subCtx), `${subCtx}/pAliqEfet`),
  };
}

function extractDeferral(parent: XmlElementNode, context: string): ParsedDeferral | null {
  const gDif = findUniqueChild(parent, "gDif", context);
  if (!gDif) {
    return null;
  }
  const subCtx = `${context}/gDif`;
  return {
    deferralRateScale4: parseRateToScale4(requireText(gDif, "pDif", subCtx), `${subCtx}/pDif`),
    deferralCents: parseMoneyToCents(requireText(gDif, "vDif", subCtx), `${subCtx}/vDif`),
  };
}

function extractRefund(parent: XmlElementNode, context: string): ParsedTaxRefund | null {
  const gDevTrib = findUniqueChild(parent, "gDevTrib", context);
  if (!gDevTrib) {
    return null;
  }
  const subCtx = `${context}/gDevTrib`;
  const pDevTribRaw = getOptionalText(gDevTrib, "pDevTrib", subCtx);
  return {
    refundRateScale4:
      pDevTribRaw !== null ? parseRateToScale4(pDevTribRaw, `${subCtx}/pDevTrib`) : null,
    refundCents: parseMoneyToCents(requireText(gDevTrib, "vDevTrib", subCtx), `${subCtx}/vDevTrib`),
  };
}

function extractTaxSlice(
  parent: XmlElementNode,
  groupName: "gIBSUF" | "gIBSMun" | "gCBS",
  rateTag: "pIBSUF" | "pIBSMun" | "pCBS",
  valueTag: "vIBSUF" | "vIBSMun" | "vCBS",
  context: string,
): ParsedTaxSlice {
  const node = requireUniqueChild(parent, groupName, context);
  const subCtx = `${context}/${groupName}`;
  return {
    nominalRateScale4: parseRateToScale4(requireText(node, rateTag, subCtx), `${subCtx}/${rateTag}`),
    deferral: extractDeferral(node, subCtx),
    refund: extractRefund(node, subCtx),
    reduction: extractReduction(node, subCtx),
    valueCents: parseMoneyToCents(requireText(node, valueTag, subCtx), `${subCtx}/${valueTag}`),
  };
}

function extractPresumedCreditSlice(
  parent: XmlElementNode,
  groupName: "gIBSCredPres" | "gCBSCredPres",
  context: string,
): ParsedPresumedCreditSlice | null {
  const node = findUniqueChild(parent, groupName, context);
  if (!node) {
    return null;
  }
  const subCtx = `${context}/${groupName}`;
  const vCredPresRaw = getOptionalText(node, "vCredPres", subCtx);
  const vCredPresCondSusRaw = getOptionalText(node, "vCredPresCondSus", subCtx);

  if (vCredPresRaw !== null && vCredPresCondSusRaw !== null) {
    throw new XmlParseError(
      "XML_DUPLICATE_TAG",
      `Tags mutuamente exclusivas <vCredPres> e <vCredPresCondSus> presentes em ${subCtx}.`,
    );
  }
  if (vCredPresRaw === null && vCredPresCondSusRaw === null) {
    throw new XmlParseError(
      "XML_MISSING_REQUIRED_TAG",
      `Esperada tag <vCredPres> ou <vCredPresCondSus> em ${subCtx}.`,
    );
  }

  return {
    rateScale4: parseRateToScale4(requireText(node, "pCredPres", subCtx), `${subCtx}/pCredPres`),
    creditCents:
      vCredPresRaw !== null ? parseMoneyToCents(vCredPresRaw, `${subCtx}/vCredPres`) : null,
    suspendedCreditCents:
      vCredPresCondSusRaw !== null
        ? parseMoneyToCents(vCredPresCondSusRaw, `${subCtx}/vCredPresCondSus`)
        : null,
  };
}

function extractCredPresOper(
  ibsCbsNode: XmlElementNode,
  context: string,
): ParsedCredPresOper | null {
  const node = findUniqueChild(ibsCbsNode, "gCredPresOper", context);
  if (!node) {
    return null;
  }
  const subCtx = `${context}/gCredPresOper`;
  return {
    baseCents: parseMoneyToCents(requireText(node, "vBCCredPres", subCtx), `${subCtx}/vBCCredPres`),
    code: requireText(node, "cCredPres", subCtx),
    ibs: extractPresumedCreditSlice(node, "gIBSCredPres", subCtx),
    cbs: extractPresumedCreditSlice(node, "gCBSCredPres", subCtx),
  };
}

function extractIbsCbsDetails(
  gIbsCbsNode: XmlElementNode,
  context: string,
): ParsedIbsCbsDetails {
  const gRedBc = findUniqueChild(gIbsCbsNode, "gRedBC", context);
  const vRedBcIbsRaw = gRedBc ? getOptionalText(gRedBc, "vRedBCIBS", `${context}/gRedBC`) : null;
  const vRedBcCbsRaw = gRedBc ? getOptionalText(gRedBc, "vRedBCCBS", `${context}/gRedBC`) : null;

  const gCbsNode = requireUniqueChild(gIbsCbsNode, "gCBS", context);
  const hasCbsTransition408 = findUniqueChild(gCbsNode, "indTransicao408", `${context}/gCBS`) !== null;
  const hasCbsAlcZfm = findUniqueChild(gCbsNode, "gALCZFMCBS", `${context}/gCBS`) !== null;
  const hasTribRegular = findUniqueChild(gIbsCbsNode, "gTribRegular", context) !== null;

  return {
    baseCents: parseMoneyToCents(requireText(gIbsCbsNode, "vBC", context), `${context}/vBC`),
    hasBaseReduction: gRedBc !== null,
    baseReductionIbsCents:
      vRedBcIbsRaw !== null ? parseMoneyToCents(vRedBcIbsRaw, `${context}/gRedBC/vRedBCIBS`) : 0,
    baseReductionCbsCents:
      vRedBcCbsRaw !== null ? parseMoneyToCents(vRedBcCbsRaw, `${context}/gRedBC/vRedBCCBS`) : 0,
    ibsUf: extractTaxSlice(gIbsCbsNode, "gIBSUF", "pIBSUF", "vIBSUF", context),
    ibsMun: extractTaxSlice(gIbsCbsNode, "gIBSMun", "pIBSMun", "vIBSMun", context),
    ibsTotalCents: parseMoneyToCents(requireText(gIbsCbsNode, "vIBS", context), `${context}/vIBS`),
    cbs: extractTaxSlice(gIbsCbsNode, "gCBS", "pCBS", "vCBS", context),
    hasTribRegular,
    hasCbsTransition408,
    hasCbsAlcZfm,
  };
}

function extractCreditReversal(
  parent: XmlElementNode,
  context: string,
): ParsedCreditReversal | null {
  const node = findUniqueChild(parent, "gEstornoCred", context);
  if (!node) {
    return null;
  }
  const subCtx = `${context}/gEstornoCred`;
  return {
    ibsCents: parseMoneyToCents(
      requireText(node, "vIBSEstCred", subCtx),
      `${subCtx}/vIBSEstCred`,
    ),
    cbsCents: parseMoneyToCents(
      requireText(node, "vCBSEstCred", subCtx),
      `${subCtx}/vCBSEstCred`,
    ),
  };
}

function extractSimplesTaxSlice(
  node: XmlElementNode,
  rateTag: "pIBSSN" | "pCBSSN",
  valueTag: "vIBSSN" | "vCBSSN",
  context: string,
): ParsedSimplesTaxSlice {
  return {
    rateScale4: parseRateToScale4(requireText(node, rateTag, context), `${context}/${rateTag}`),
    valueCents: parseMoneyToCents(requireText(node, valueTag, context), `${context}/${valueTag}`),
  };
}

function extractSimplesTaxes(
  ibsCbsNode: XmlElementNode,
  context: string,
): ParsedSimplesTaxes | null {
  const node = findUniqueChild(ibsCbsNode, "gTribSN", context);
  if (!node) {
    return null;
  }
  const subCtx = `${context}/gTribSN`;
  const ibsNode = findUniqueChild(node, "gIBSSN", subCtx);
  const cbsNode = requireUniqueChild(node, "gCBSSN", subCtx);
  return {
    ibs: ibsNode ? extractSimplesTaxSlice(ibsNode, "pIBSSN", "vIBSSN", `${subCtx}/gIBSSN`) : null,
    cbs: extractSimplesTaxSlice(cbsNode, "pCBSSN", "vCBSSN", `${subCtx}/gCBSSN`),
  };
}

function extractSimplesTotals(
  totalNode: XmlElementNode,
  context: string,
): ParsedSimplesTotals | null {
  const node = findUniqueChild(totalNode, "gTribSN", context);
  if (!node) {
    return null;
  }
  const subCtx = `${context}/gTribSN`;
  return {
    ibsCents: parseMoneyToCents(requireText(node, "vIBSSN", subCtx), `${subCtx}/vIBSSN`),
    cbsCents: parseMoneyToCents(requireText(node, "vCBSSN", subCtx), `${subCtx}/vCBSSN`),
  };
}

function findUnrecognizedItemTags(
  ibsCbsNode: XmlElementNode,
  gIbsCbsNode: XmlElementNode | null,
): readonly string[] {
  const tags = [...findUnrecognizedTags(ibsCbsNode, "IBSCBS")];
  if (gIbsCbsNode) {
    tags.push(...findUnrecognizedTags(gIbsCbsNode, "gIBSCBS", "gIBSCBS/"));
    for (const child of gIbsCbsNode.children) {
      if (child.name === "gIBSUF" || child.name === "gIBSMun" || child.name === "gCBS") {
        tags.push(...findUnrecognizedTags(child, child.name, `gIBSCBS/${child.name}/`));
      }
    }
  }
  return tags;
}

function extractIbsCbsGroup(impostoNode: XmlElementNode, itemNumber: number): ParsedIbsCbsGroup | null {
  const ctx = `det[${itemNumber}]/imposto`;
  const ibsCbsNode = findUniqueChild(impostoNode, "IBSCBS", ctx);
  if (!ibsCbsNode) {
    return null;
  }

  const ibsCtx = `${ctx}/IBSCBS`;
  const gIbsCbsNode = findUniqueChild(ibsCbsNode, "gIBSCBS", ibsCtx);
  const details = gIbsCbsNode ? extractIbsCbsDetails(gIbsCbsNode, `${ibsCtx}/gIBSCBS`) : null;
  const credPresOper = extractCredPresOper(ibsCbsNode, ibsCtx);

  const specialGroups: SpecialIbsCbsGroup[] = [];
  for (const groupTag of [
    "gIBSCBSMono",
    "gTransfCred",
    "gAjusteCompet",
    "gTribSN",
    "gCredPresIBSZFM",
    "gEstornoCred",
  ] as const) {
    if (findUniqueChild(ibsCbsNode, groupTag, ibsCtx) !== null) {
      specialGroups.push(groupTag);
    }
  }
  if (details?.hasTribRegular) {
    specialGroups.push("gTribRegular");
  }
  if (gIbsCbsNode && findUniqueChild(gIbsCbsNode, "gTribCompraGov", `${ibsCtx}/gIBSCBS`)) {
    specialGroups.push("gTribCompraGov");
  }
  if (details?.hasCbsAlcZfm) {
    specialGroups.push("gALCZFMCBS");
  }
  if (details?.hasCbsTransition408) {
    specialGroups.push("indTransicao408");
  }

  return {
    cst: getOptionalText(ibsCbsNode, "CST", ibsCtx),
    cClassTrib: getOptionalText(ibsCbsNode, "cClassTrib", ibsCtx),
    details,
    credPresOper,
    specialGroups,
    creditReversal: extractCreditReversal(ibsCbsNode, ibsCtx),
    simplesTaxes: extractSimplesTaxes(ibsCbsNode, ibsCtx),
    unrecognizedTags: findUnrecognizedItemTags(ibsCbsNode, gIbsCbsNode),
  };
}

function extractIbsTotSlice(
  parent: XmlElementNode,
  groupName: "gIBSUF" | "gIBSMun",
  valueTag: "vIBSUF" | "vIBSMun",
  context: string,
): ParsedIbsTotSlice {
  const node = requireUniqueChild(parent, groupName, context);
  const subCtx = `${context}/${groupName}`;
  return {
    deferralCents: parseMoneyToCents(requireText(node, "vDif", subCtx), `${subCtx}/vDif`),
    refundCents: parseMoneyToCents(requireText(node, "vDevTrib", subCtx), `${subCtx}/vDevTrib`),
    valueCents: parseMoneyToCents(requireText(node, valueTag, subCtx), `${subCtx}/${valueTag}`),
  };
}

function extractTotals(infNfe: XmlElementNode): ParsedIbsCbsTotals | null {
  const totalNode = findUniqueChild(infNfe, "total", "infNFe");
  if (!totalNode) {
    return null;
  }
  const ibsCbsTot = findUniqueChild(totalNode, "IBSCBSTot", "infNFe/total");
  if (!ibsCbsTot) {
    return null;
  }

  const ctx = "infNFe/total/IBSCBSTot";
  const vBcRaw = getOptionalText(ibsCbsTot, "vBCIBSCBS", ctx);
  const gIbsNode = findUniqueChild(ibsCbsTot, "gIBS", ctx);
  const gCbsNode = findUniqueChild(ibsCbsTot, "gCBS", ctx);

  return {
    baseCents: vBcRaw !== null ? parseMoneyToCents(vBcRaw, `${ctx}/vBCIBSCBS`) : null,
    ibs: gIbsNode
      ? {
          uf: extractIbsTotSlice(gIbsNode, "gIBSUF", "vIBSUF", `${ctx}/gIBS`),
          mun: extractIbsTotSlice(gIbsNode, "gIBSMun", "vIBSMun", `${ctx}/gIBS`),
          totalCents: parseMoneyToCents(
            requireText(gIbsNode, "vIBS", `${ctx}/gIBS`),
            `${ctx}/gIBS/vIBS`,
          ),
          presumedCreditCents: parseMoneyToCents(
            requireText(gIbsNode, "vCredPres", `${ctx}/gIBS`),
            `${ctx}/gIBS/vCredPres`,
          ),
          suspendedPresumedCreditCents: parseMoneyToCents(
            requireText(gIbsNode, "vCredPresCondSus", `${ctx}/gIBS`),
            `${ctx}/gIBS/vCredPresCondSus`,
          ),
        }
      : null,
    cbs: gCbsNode
      ? {
          deferralCents: parseMoneyToCents(
            requireText(gCbsNode, "vDif", `${ctx}/gCBS`),
            `${ctx}/gCBS/vDif`,
          ),
          refundCents: parseMoneyToCents(
            requireText(gCbsNode, "vDevTrib", `${ctx}/gCBS`),
            `${ctx}/gCBS/vDevTrib`,
          ),
          totalCents: parseMoneyToCents(
            requireText(gCbsNode, "vCBS", `${ctx}/gCBS`),
            `${ctx}/gCBS/vCBS`,
          ),
          presumedCreditCents: parseMoneyToCents(
            requireText(gCbsNode, "vCredPres", `${ctx}/gCBS`),
            `${ctx}/gCBS/vCredPres`,
          ),
          suspendedPresumedCreditCents: parseMoneyToCents(
            requireText(gCbsNode, "vCredPresCondSus", `${ctx}/gCBS`),
            `${ctx}/gCBS/vCredPresCondSus`,
          ),
        }
      : null,
    creditReversal: extractCreditReversal(ibsCbsTot, ctx),
    simplesTaxes: extractSimplesTotals(ibsCbsTot, ctx),
    uncheckedGroups: (["gMono", "gTribSN"] as const).filter(
      (group) => findUniqueChild(ibsCbsTot, group, ctx) !== null,
    ),
    unrecognizedTags: findUnrecognizedTags(ibsCbsTot, "IBSCBSTot"),
  };
}

function extractIssuer(infNfe: XmlElementNode): ParsedNfeIssuer | null {
  const emitNode = findUniqueChild(infNfe, "emit", "infNFe");
  if (!emitNode) {
    return null;
  }
  const ctx = "infNFe/emit";
  const cnpj = getOptionalText(emitNode, "CNPJ", ctx);
  const cpf = getOptionalText(emitNode, "CPF", ctx);
  if (cnpj !== null && cpf !== null) {
    throw new XmlParseError(
      "XML_DUPLICATE_TAG",
      `Tags mutuamente exclusivas <CNPJ> e <CPF> presentes em ${ctx}.`,
    );
  }
  const validCnpj = readCnpj(cnpj);
  const validCpf = readCpf(cpf);
  return {
    taxId: validCnpj ?? validCpf,
    taxIdType: validCnpj !== null ? "CNPJ" : validCpf !== null ? "CPF" : null,
    name: limitName(getOptionalText(emitNode, "xNome", ctx)),
    taxRegimeCode: getOptionalText(emitNode, "CRT", ctx),
    ibsCbsRegimeType: getOptionalText(emitNode, "tpRegimeIBSCBS", ctx),
  };
}

function extractAnpProductCode(prod: XmlElementNode, context: string): string | null {
  const comb = findUniqueChild(prod, "comb", context);
  return comb ? getOptionalText(comb, "cProdANP", `${context}/comb`) : null;
}

function extractGovPurchase(ideNode: XmlElementNode): ParsedGovPurchase | null {
  const gCompraGov = findUniqueChild(ideNode, "gCompraGov", "infNFe/ide");
  if (!gCompraGov) {
    return null;
  }
  const ctx = "infNFe/ide/gCompraGov";
  return {
    entityType: getOptionalText(gCompraGov, "tpEnteGov", ctx),
    reductionRateScale4: parseRateToScale4(
      requireText(gCompraGov, "pRedutor", ctx),
      `${ctx}/pRedutor`,
    ),
    operationType: getOptionalText(gCompraGov, "tpOperGov", ctx),
  };
}

/**
 * Faz o parse seguro de um XML de NF-e (modelo 55) — aceitando `<nfeProc>` ou `<NFe>` na raiz —
 * e extrai os dados estruturados necessários às regras de conferência de IBS e CBS.
 */
export function parseNfeXml(xmlInput: string, options: ParseOptions = {}): ParsedNfe {
  return extractNfe(parseXmlStrict(xmlInput, options));
}

/** Extrai a NF-e de um XML já lido por parseXmlStrict. */
export function extractNfe(root: XmlElementNode): ParsedNfe {
  let nfeNode: XmlElementNode;
  if (root.name === "nfeProc") {
    nfeNode = requireUniqueChild(root, "NFe", "nfeProc");
  } else if (root.name === "NFe") {
    nfeNode = root;
  } else {
    throw new XmlParseError("XML_NOT_NFE", describeOtherDocument(root));
  }

  const infNfe = requireUniqueChild(nfeNode, "infNFe", "NFe");
  const ide = requireUniqueChild(infNfe, "ide", "infNFe");
  const model = requireText(ide, "mod", "infNFe/ide");

  if (model !== "55") {
    throw new XmlParseError("XML_UNSUPPORTED_MODEL", describeOtherModel(model));
  }

  const accessKey = readAccessKey(infNfe.attributes.get("Id") ?? null);
  const issuedAt = extractIssuedDate(getOptionalText(ide, "dhEmi", "infNFe/ide"));

  const detNodes = findAllChildren(infNfe, "det");
  const seenItemNumbers = new Set<number>();
  const items: ParsedNfeItem[] = [];

  for (let idx = 0; idx < detNodes.length; idx += 1) {
    const det = detNodes[idx]!;
    const nItemAttr = det.attributes.get("nItem");
    if (!nItemAttr || !/^[1-9]\d{0,3}$/.test(nItemAttr)) {
      throw new XmlParseError(
        "XML_MALFORMED",
        `Atributo nItem ausente ou inválido no item de posição ${idx + 1}.`,
      );
    }
    const itemNumber = Number.parseInt(nItemAttr, 10);
    if (seenItemNumbers.has(itemNumber)) {
      throw new XmlParseError(
        "XML_DUPLICATE_TAG",
        `Número de item nItem=${itemNumber} duplicado na NF-e.`,
      );
    }
    seenItemNumbers.add(itemNumber);

    const prod = findUniqueChild(det, "prod", `det[${itemNumber}]`);
    const prodCtx = `det[${itemNumber}]/prod`;
    const imposto = requireUniqueChild(det, "imposto", `det[${itemNumber}]`);

    items.push({
      itemNumber,
      productCode: prod ? getOptionalText(prod, "cProd", prodCtx) : null,
      description: prod ? getOptionalText(prod, "xProd", prodCtx) : null,
      cfop: prod ? getOptionalText(prod, "CFOP", prodCtx) : null,
      anpProductCode: prod ? extractAnpProductCode(prod, prodCtx) : null,
      simplesActivityCode: prod ? getOptionalText(prod, "cAtivSN", prodCtx) : null,
      ibsCbs: extractIbsCbsGroup(imposto, itemNumber),
    });
  }

  return {
    document: {
      model,
      accessKey,
      number: readInvoiceNumber(getOptionalText(ide, "nNF", "infNFe/ide")),
      series: readSeries(getOptionalText(ide, "serie", "infNFe/ide")),
      issuedAt,
      movedAt: extractIssuedDate(getOptionalText(ide, "dhSaiEnt", "infNFe/ide")),
      expectedDeliveryAt: extractIssuedDate(getOptionalText(ide, "dPrevEntrega", "infNFe/ide")),
      environmentType: getOptionalText(ide, "tpAmb", "infNFe/ide"),
      issuePurpose: getOptionalText(ide, "finNFe", "infNFe/ide"),
      debitNoteType: getOptionalText(ide, "tpNFDebito", "infNFe/ide"),
      creditNoteType: getOptionalText(ide, "tpNFCredito", "infNFe/ide"),
      issuer: extractIssuer(infNfe),
      govPurchase: extractGovPurchase(ide),
    },
    items,
    totals: extractTotals(infNfe),
  };
}
