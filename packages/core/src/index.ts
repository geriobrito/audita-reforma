import { getManifest } from "@audita-reforma/dados";
import type { DataManifest, DataManifestEntry } from "@audita-reforma/dados";

export { CoreError, XmlParseError, XmlSecurityError } from "./errors.js";
export type { CoreErrorCode } from "./errors.js";
export {
  MAX_MONEY_CENTS,
  RATE_SCALE4_ONE_HUNDRED_PERCENT,
  bpsToScale4,
  calculateEffectiveRateScale4,
  calculateExpectedTaxCents,
  formatCentsBrl,
  formatRateScale4Percent,
  parseMoneyToCents,
  parseRateToScale4,
  roundHalfUpDiv,
  sumCentsSafe,
  utf8ByteLength,
} from "./money.js";
export {
  CORE_VERSION,
  auditNfeXml,
  auditParsedNfe,
  evaluateCr001,
  evaluateCr002,
  evaluateCr003,
  evaluateCr004,
  evaluateCr005,
  evaluateCr006,
} from "./rules/index.js";
export { NFE_SCHEMA_PROVENANCE } from "./rules/legal-basis.js";
export { parseNfeXml } from "./xml/nfe-extractor.js";
export { DEFAULT_PARSE_LIMITS, parseXmlStrict } from "./xml/parser.js";
export type { XmlElementNode } from "./xml/parser.js";
export type {
  AuditFinding,
  AuditNotice,
  AuditResult,
  AuditSummary,
  FindingSeverity,
  LegalBasis,
  OfficialTableProvenance,
  ParseOptions,
  ParsedCredPresOper,
  ParsedDeferral,
  ParsedGovPurchase,
  ParsedIbsCbsDetails,
  ParsedIbsCbsGroup,
  ParsedIbsCbsTotals,
  ParsedIbsTotSlice,
  ParsedNfe,
  ParsedNfeDocumentMeta,
  ParsedNfeIssuer,
  ParsedNfeItem,
  ParsedPresumedCreditSlice,
  ParsedReduction,
  ParsedTaxRefund,
  ParsedTaxSlice,
  RuleCode,
  SchemaProvenance,
  SpecialIbsCbsGroup,
} from "./types.js";

export function getLoadedManifest(): DataManifest {
  return getManifest();
}

export type { DataManifest, DataManifestEntry };
