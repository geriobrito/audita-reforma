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
export { calculateIbsCbs } from "./calculator/index.js";
export type {
  CalculatedTax,
  CalculatorInput,
  CalculatorRegime,
  CalculatorResult,
  NotCalculatedCause,
} from "./calculator/types.js";
export { CONTEXT_QUESTIONS, getAnswerLabel } from "./context/questions.js";
export type { ContextAnswer, ContextQuestion, NoteAnswers, QuestionId } from "./context/questions.js";
export { listContextQuestions } from "./context/list-questions.js";
export type { ApplicableQuestion } from "./context/list-questions.js";
export { findReferenceDate, isNoteReached } from "./context/confirmations.js";
export type {
  ContextConfirmation,
  IssuerPeriodScope,
  NotesScope,
} from "./context/confirmations.js";
export { readCnpj, readCpf } from "./xml/official-format.js";
export { isOtherDocumentError } from "./xml/other-document.js";
export { OFFICIAL_SOURCE_HOSTS, splitLegalCitations } from "./legal-sources.js";
export type { LegalCitationPart, LegalSourceFormat, LegalSourceLink } from "./legal-sources.js";
export { ACTION_GUIDANCE } from "./rules/actions.js";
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
  evaluateCr007,
} from "./rules/index.js";
export { auditXml } from "./rules/audit-xml.js";
export { auditNfseXml, auditParsedNfse } from "./rules/nfse/index.js";
export {
  NFSE_SCHEMA_PROVENANCE,
  buildCr101LegalBasis,
  buildCr102LegalBasis,
  buildCr103LegalBasis,
  buildCr104LegalBasis,
  buildCr105LegalBasis,
  buildCr106LegalBasis,
  buildCr107LegalBasis,
  buildCr108LegalBasis,
  buildCr109LegalBasis,
} from "./rules/nfse/legal-basis.js";
export { getFindingScope, getNoticeKind, getNoticeScope } from "./rules/tax-summary.js";
export type { OccurrenceScope } from "./rules/tax-summary.js";
export {
  NFE_SCHEMA_PROVENANCE,
  buildCr001LegalBasis,
  buildCr002LegalBasis,
  buildCr003LegalBasis,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
  buildCr006LegalBasis,
  buildCr007LegalBasis,
} from "./rules/legal-basis.js";
export { parseNfeXml } from "./xml/nfe-extractor.js";
export { parseNfseXml } from "./xml/nfse-extractor.js";
export { DEFAULT_PARSE_LIMITS, parseXmlStrict } from "./xml/parser.js";
export type { XmlElementNode } from "./xml/parser.js";
export type {
  AppliedConfirmation,
  AuditFinding,
  AuditNotice,
  AuditOptions,
  AuditResult,
  AuditSummary,
  DocumentType,
  FindingRejection,
  FindingSeverity,
  LegalBasis,
  NfseNoticeGroup,
  NoticeKind,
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
  ParsedSimplesTaxSlice,
  ParsedSimplesTaxes,
  ParsedSimplesTotals,
  ParsedNfse,
  ParsedNfseAmounts,
  ParsedNfseContent,
  ParsedNfseDeclaration,
  ParsedNfsePisCofins,
  ParsedNfseTaxSlice,
  ParsedNfseTaxes,
  ParsedPresumedCreditSlice,
  ParsedReduction,
  ParsedTaxRefund,
  ParsedTaxSlice,
  TaxName,
  TaxRateSummary,
  TaxStatus,
  TaxSummary,
  RejectionStatus,
  RuleCode,
  SchemaProvenance,
  SpecialIbsCbsGroup,
} from "./types.js";

export {
  buildBatchReport,
  classifyInvoiceStatus,
  createBatchCollector,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
  sumItemTaxDifferences,
  summarizeBatchInvoices,
} from "./report/batch.js";
export type { BatchCollector, ItemTaxDifferences } from "./report/batch.js";
export {
  describeCauseImpact,
  describeFindingComparison,
  getExpectedKind,
  groupByCause,
} from "./report/causes.js";
export type {
  ExpectedKind,
  FindingCause,
  FindingComparison,
  InvoiceCauses,
} from "./report/causes.js";
export {
  escapeCsvCell,
  formatReportAsCsv,
  generateReportCsv,
  neutralizeCsvFormula,
} from "./report/csv.js";
export type { CsvReportOptions } from "./report/csv.js";
export {
  describeBatchOmission,
  describeConfirmation,
  describeConfirmationEffect,
  describeDuplicateInvoice,
  describeInvoiceOmission,
  formatBigIntCentsBrl,
  formatIssuedAtPtBr,
  formatLegalBasisSummary,
  formatSignedCentsForCsv,
  formatStatusLabel,
  formatTaxId,
} from "./report/format-helpers.js";
export { describeBatchImpact } from "./report/impact.js";
export type { BatchImpact, BatchImpactRow } from "./report/impact.js";
export { formatReportAsJson, generateReportJson } from "./report/json.js";
export { createLegalBasisRegistry, joinInParts } from "./report/parts.js";
export type { LegalBasisEntry, LegalBasisRegistry } from "./report/parts.js";
export { describeRejection } from "./report/rejection.js";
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
