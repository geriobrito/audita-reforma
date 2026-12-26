import { findClassTrib, findCst, isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate } from "@audita-reforma/dados";
import type { AuditFinding, ParsedNfeItem } from "../types.js";
import { describeCode, quoteCode } from "../xml/official-format.js";
import { FINDING_ACTIONS } from "./actions.js";
import { OUT_OF_VALIDITY_REASON } from "./cr002.js";
import { buildCr003LegalBasis } from "./legal-basis.js";
import { createFinding } from "./registry/create.js";
import { ntRule } from "./registry/nt-rules.js";
import { sefazRejection } from "./registry/rejections.js";

/**
 * CR003 — Verifica se o cClassTrib informado existe na tabela oficial, é compatível com o CST
 * do item, é permitido na NF-e (modelo 55) e estava vigente na data de emissão (dhEmi).
 */
export function evaluateCr003(
  item: ParsedNfeItem,
  issuedAt: IsoDate | null,
): readonly AuditFinding[] {
  if (!item.ibsCbs) {
    return [];
  }

  const { cst, cClassTrib } = item.ibsCbs;
  if (cClassTrib === null) {
    return [
      createFinding("CR003.missing", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.cClassTrib",
        message: `Item ${item.itemNumber}: campo cClassTrib ausente dentro do grupo IBSCBS.`,
        expected: "cClassTrib de 6 dígitos constante da tabela oficial",
        found: "ausente",
        legalBasis: buildCr003LegalBasis(),
        action: FINDING_ACTIONS.chooseClassTrib(cst, issuedAt),
      }),
    ];
  }

  const classEntry = findClassTrib(cClassTrib);
  if (!classEntry) {
    return [
      createFinding("CR003.unknown", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.cClassTrib",
        message: `Item ${item.itemNumber}: cClassTrib ${quoteCode("cClassTrib", cClassTrib)} não existe na tabela oficial de IBS/CBS.`,
        expected: "cClassTrib constante da tabela oficial (IT 2025.002 v1.80)",
        found: describeCode("cClassTrib", cClassTrib),
        legalBasis: buildCr003LegalBasis(),
        action: FINDING_ACTIONS.chooseClassTrib(cst, issuedAt),
        rejection: sefazRejection(ntRule("UB14-10"), issuedAt),
      }),
    ];
  }

  const findings: AuditFinding[] = [];

  if (cst !== null && classEntry.cst !== cst) {
    findings.push(
      createFinding("CR003.otherCst", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.cClassTrib",
        message: `Item ${item.itemNumber}: cClassTrib "${cClassTrib}" (${classEntry.name}) pertence ao CST "${classEntry.cst}", mas o item informa CST ${quoteCode("CST", cst)}.`,
        expected: `CST ${classEntry.cst} para cClassTrib ${cClassTrib}`,
        found: `CST ${describeCode("CST", cst)}`,
        legalBasis: buildCr003LegalBasis(classEntry.legalBasis.lc214Article),
        action: FINDING_ACTIONS.resolveCodeMismatch(
          classEntry,
          findCst(cst)?.code ?? null,
          issuedAt,
        ),
        rejection: sefazRejection(ntRule("UB14-20"), issuedAt),
      }),
    );
  }

  if (!classEntry.documents.nfe) {
    findings.push(
      createFinding("CR003.notInNfe", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.cClassTrib",
        message: `Item ${item.itemNumber}: cClassTrib "${cClassTrib}" (${classEntry.name}) não é permitido na NF-e (modelo 55), segundo a tabela oficial.`,
        expected: "cClassTrib permitido na NF-e (modelo 55)",
        found: cClassTrib,
        legalBasis: buildCr003LegalBasis(classEntry.legalBasis.lc214Article),
        action: FINDING_ACTIONS.classTribNotInNfe,
        rejection: sefazRejection(ntRule("UB14-25"), issuedAt),
      }),
    );
  }

  if (issuedAt !== null && !isValidAtDate(classEntry.validity, issuedAt)) {
    const startLabel = classEntry.validity.start ?? "sem início";
    const endLabel = classEntry.validity.end ?? "sem término";
    findings.push(
      createFinding("CR003.expired", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.cClassTrib",
        message: `Item ${item.itemNumber}: cClassTrib "${cClassTrib}" estava fora de vigência na data de emissão ${issuedAt} (vigência oficial: ${startLabel} a ${endLabel}). ${OUT_OF_VALIDITY_REASON}`,
        expected: `cClassTrib vigente em ${issuedAt}`,
        found: `${cClassTrib} (vigência ${startLabel} a ${endLabel})`,
        legalBasis: buildCr003LegalBasis(classEntry.legalBasis.lc214Article),
        action: FINDING_ACTIONS.outOfValidity("cClassTrib", issuedAt),
      }),
    );
  }

  return findings;
}
