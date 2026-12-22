import { getManifest } from "@audita-reforma/dados";
import type {
  AuditFinding,
  AuditNotice,
  AuditResult,
  ParseOptions,
  ParsedNfe,
  SpecialIbsCbsGroup,
} from "../types.js";
import { parseNfeXml } from "../xml/nfe-extractor.js";
import { evaluateCr001 } from "./cr001.js";
import { evaluateCr002 } from "./cr002.js";
import { evaluateCr003 } from "./cr003.js";
import { evaluateCr004 } from "./cr004.js";
import { evaluateCr005 } from "./cr005.js";
import { evaluateCr006 } from "./cr006.js";

const SPECIAL_GROUP_LABELS: Record<SpecialIbsCbsGroup, string> = {
  gIBSCBSMono: "tributação monofásica (gIBSCBSMono)",
  gTransfCred: "transferência de crédito (gTransfCred)",
  gAjusteCompet: "ajuste de competência (gAjusteCompet)",
  gTribSN: "tributação no Simples Nacional (gTribSN)",
  gCredPresIBSZFM: "crédito presumido IBS ZFM (gCredPresIBSZFM)",
  gTribRegular: "tributação regular complementar (gTribRegular)",
  gALCZFMCBS: "regime específico ALC/ZFM da CBS (gALCZFMCBS)",
  indTransicao408: "regra de transição do art. 408 da LC 214/2025 (indTransicao408)",
};

export const CORE_VERSION = "0.1.1";

export function auditParsedNfe(nfe: ParsedNfe): AuditResult {
  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [];
  const govReduction = nfe.document.govPurchase?.reductionRateScale4 ?? 0;

  let checkedItems = 0;

  for (const item of nfe.items) {
    checkedItems += 1;

    if (item.ibsCbs) {
      for (const group of item.ibsCbs.specialGroups) {
        notices.push({
          code: "NOT_CHECKED",
          itemNumber: item.itemNumber,
          group,
          message: `Item ${item.itemNumber}: contém ${SPECIAL_GROUP_LABELS[group]}, ainda não recalculado automaticamente por esta versão do núcleo.`,
        });
      }
    }

    const cr001 = evaluateCr001(item, nfe.document);
    findings.push(...cr001.findings);
    notices.push(...cr001.notices);

    findings.push(...evaluateCr002(item, nfe.document.issuedAt));
    findings.push(...evaluateCr003(item, nfe.document.issuedAt));
    findings.push(...evaluateCr004(item, govReduction));

    const cr005 = evaluateCr005(item, govReduction);
    findings.push(...cr005.findings);
    notices.push(...cr005.notices);
  }

  findings.push(...evaluateCr006(nfe));

  const errorCount = findings.filter((item) => item.severity === "error").length;
  const warningCount = findings.filter((item) => item.severity === "warning").length;

  return {
    coreVersion: CORE_VERSION,
    document: nfe.document,
    dataManifestVersion: getManifest().schemaVersion,
    summary: {
      totalItems: nfe.items.length,
      checkedItems,
      findingsCount: findings.length,
      errorCount,
      warningCount,
      noticesCount: notices.length,
      isValid: errorCount === 0,
    },
    findings,
    notices,
  };
}

export function auditNfeXml(xmlInput: string, options?: ParseOptions): AuditResult {
  const parsed = parseNfeXml(xmlInput, options);
  return auditParsedNfe(parsed);
}

export {
  evaluateCr001,
  evaluateCr002,
  evaluateCr003,
  evaluateCr004,
  evaluateCr005,
  evaluateCr006,
};
