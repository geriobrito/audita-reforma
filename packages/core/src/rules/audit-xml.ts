import type { AuditResult, ParseOptions } from "../types.js";
import { extractNfe } from "../xml/nfe-extractor.js";
import { extractNfse, isNationalNfse } from "../xml/nfse-extractor.js";
import { parseXmlStrict } from "../xml/parser.js";
import { auditParsedNfe } from "./index.js";
import { auditParsedNfse } from "./nfse/index.js";

/** Confere uma NF-e (modelo 55) ou uma NFS-e nacional, conforme a raiz do XML. */
export function auditXml(xmlInput: string, options: ParseOptions = {}): AuditResult {
  const root = parseXmlStrict(xmlInput, options);
  return isNationalNfse(root) ? auditParsedNfse(extractNfse(root)) : auditParsedNfe(extractNfe(root));
}
