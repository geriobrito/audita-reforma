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
export {
  NFE_SCHEMA_PROVENANCE,
  buildCr001LegalBasis,
  buildCr002LegalBasis,
  buildCr003LegalBasis,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
  buildCr006LegalBasis,
} from "./rules/legal-basis.js";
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
  ParsedCreditReversal,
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

export {
  buildBatchReport,
  classifyInvoiceStatus,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
  sumItemTaxDifferences,
  summarizeBatchInvoices,
} from "./report/batch.js";
export type { ItemTaxDifferences } from "./report/batch.js";
export { escapeCsvCell, formatReportAsCsv, neutralizeCsvFormula } from "./report/csv.js";
export {
  formatBigIntCentsBrl,
  formatIssuedAtPtBr,
  formatLegalBasisSummary,
  formatSignedCentsForCsv,
  formatStatusLabel,
  formatTaxId,
} from "./report/format-helpers.js";
export { formatReportAsJson } from "./report/json.js";
export { DEFAULT_BATCH_LIMITS } from "./report/types.js";
export type {
  BatchAuditReport,
  BatchFileErrorCode,
  BatchInvoiceDuplicate,
  BatchInvoiceError,
  BatchInvoiceReport,
  BatchLimits,
  BatchSummary,
  InvoiceAuditStatus,
} from "./report/types.js";

export function getLoadedManifest(): DataManifest {
  return getManifest();
}

export type { DataManifest, DataManifestEntry };
