import { findClassTrib, findClassTribsByCst, findCst, isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate, ValidityPeriod } from "@audita-reforma/dados";
import { formatIsoDateBr } from "../../calendar-date.js";
import type { AuditFinding, ParsedNfseDeclaration } from "../../types.js";
import { describeCode, quoteCode } from "../../xml/official-format.js";
import { OUT_OF_VALIDITY_REASON } from "../cr002.js";
import { createFinding } from "../registry/create.js";
import type { FindingId } from "../registry/create.js";
import { annexRejection } from "../registry/rejections.js";
import { NFSE_FINDING_ACTIONS } from "./actions.js";
import { buildCr102LegalBasis, buildCr103LegalBasis } from "./legal-basis.js";
import type { NfseLayout } from "./legal-basis.js";

type DeclaredCodes = Pick<ParsedNfseDeclaration, "cst" | "cClassTrib">;

const TABLE = "IT 2025.002 v1.80";
const MAX_LISTED_CODES = 3;

/** cClassTrib que o CST admite na NFS-e, quando são poucos o bastante para listar. */
function listAdmittedClassTribs(cst: string | null, competence: IsoDate): readonly string[] {
  const codes =
    cst === null
      ? []
      : findClassTribsByCst(cst)
          .filter(
            ({ documents, validity }) => documents.nfse && isValidAtDate(validity, competence),
          )
          .map(({ code }) => code);
  return codes.length <= MAX_LISTED_CODES ? codes : [];
}

function describeValidity({ start, end }: ValidityPeriod): string {
  return `${start !== null ? formatIsoDateBr(start) : "sem início"} a ${end !== null ? formatIsoDateBr(end) : "sem término"}`;
}

/** CR102 — O CST existe na tabela oficial e está vigente na data de competência. */
export function evaluateCr102(
  { cst, cClassTrib }: DeclaredCodes,
  competence: IsoDate,
  layout: NfseLayout,
): readonly AuditFinding[] {
  const create = (
    id: Extract<FindingId, `CR102.${string}`>,
    detail: Pick<AuditFinding, "message" | "expected" | "found" | "action">,
  ): readonly AuditFinding[] => [
    createFinding(id, {
      itemNumber: null,
      field: "IBSCBS.CST",
      legalBasis: buildCr102LegalBasis(layout),
      ...detail,
    }),
  ];
  const classTrib = cClassTrib !== null ? findClassTrib(cClassTrib) : undefined;
  if (cst === null) {
    return create("CR102.missing", {
      message: "CST ausente no grupo de IBS e CBS da NFS-e.",
      expected: "CST de 3 dígitos constante da tabela oficial",
      found: "ausente",
      action: NFSE_FINDING_ACTIONS.chooseCst(classTrib),
    });
  }
  const entry = findCst(cst);
  if (entry === undefined) {
    return create("CR102.unknown", {
      message: `CST ${quoteCode("CST", cst)} não existe na tabela oficial de IBS e CBS.`,
      expected: `CST constante da tabela oficial (${TABLE})`,
      found: describeCode("CST", cst),
      action: NFSE_FINDING_ACTIONS.chooseCst(classTrib),
    });
  }
  if (!isValidAtDate(entry.validity, competence)) {
    return create("CR102.expired", {
      message: `CST "${cst}" fora de vigência na data de competência, ${formatIsoDateBr(competence)} (vigência oficial: ${describeValidity(entry.validity)}). ${OUT_OF_VALIDITY_REASON}`,
      expected: `CST vigente em ${formatIsoDateBr(competence)}`,
      found: `${cst} (vigência ${describeValidity(entry.validity)})`,
      action: NFSE_FINDING_ACTIONS.outOfValidity("CST", competence),
    });
  }
  return [];
}

/** CR103 — O cClassTrib existe, é do CST da nota, é permitido na NFS-e e está vigente. */
export function evaluateCr103(
  { cst, cClassTrib }: DeclaredCodes,
  competence: IsoDate,
  layout: NfseLayout,
): readonly AuditFinding[] {
  const create = (
    id: Extract<FindingId, `CR103.${string}`>,
    detail: Pick<AuditFinding, "message" | "expected" | "found" | "action" | "rejection">,
    specificArticle?: string | null,
  ): AuditFinding =>
    createFinding(id, {
      itemNumber: null,
      field: "IBSCBS.cClassTrib",
      legalBasis: buildCr103LegalBasis(layout, specificArticle),
      ...detail,
    });
  const admitted = listAdmittedClassTribs(cst, competence);
  if (cClassTrib === null) {
    return [
      create("CR103.missing", {
        message: "cClassTrib ausente no grupo de IBS e CBS da NFS-e.",
        expected: "cClassTrib de 6 dígitos constante da tabela oficial",
        found: "ausente",
        action: NFSE_FINDING_ACTIONS.chooseClassTrib(cst, admitted),
      }),
    ];
  }
  const entry = findClassTrib(cClassTrib);
  if (entry === undefined) {
    return [
      create("CR103.unknown", {
        message: `cClassTrib ${quoteCode("cClassTrib", cClassTrib)} não existe na tabela oficial de IBS e CBS.`,
        expected: `cClassTrib constante da tabela oficial (${TABLE})`,
        found: describeCode("cClassTrib", cClassTrib),
        action: NFSE_FINDING_ACTIONS.chooseClassTrib(cst, admitted),
        rejection: annexRejection("E0958"),
      }),
    ];
  }

  const { lc214Article } = entry.legalBasis;
  const label = `cClassTrib "${cClassTrib}" (${entry.name})`;
  const findings: AuditFinding[] = [];
  if (cst !== null && entry.cst !== cst) {
    findings.push(
      create(
        "CR103.otherCst",
        {
          message: `${label} pertence ao CST "${entry.cst}", mas a nota informa CST ${quoteCode("CST", cst)}.`,
          expected: `CST ${entry.cst} para cClassTrib ${cClassTrib}`,
          found: `CST ${describeCode("CST", cst)}`,
          action: NFSE_FINDING_ACTIONS.resolveCodeMismatch(
            entry,
            findCst(cst)?.code ?? null,
            admitted,
          ),
          rejection: annexRejection("E0959"),
        },
        lc214Article,
      ),
    );
  }
  if (!entry.documents.nfse) {
    findings.push(
      create(
        "CR103.notInNfse",
        {
          message: `${label} não é permitido na NFS-e, segundo a tabela oficial.`,
          expected: "cClassTrib permitido na NFS-e",
          found: cClassTrib,
          action: NFSE_FINDING_ACTIONS.classTribNotInNfse,
          rejection: annexRejection("E0958"),
        },
        lc214Article,
      ),
    );
  }
  if (!isValidAtDate(entry.validity, competence)) {
    findings.push(
      create(
        "CR103.expired",
        {
          message: `${label} fora de vigência na data de competência, ${formatIsoDateBr(competence)} (vigência oficial: ${describeValidity(entry.validity)}). ${OUT_OF_VALIDITY_REASON}`,
          expected: `cClassTrib vigente em ${formatIsoDateBr(competence)}`,
          found: `${cClassTrib} (vigência ${describeValidity(entry.validity)})`,
          action: NFSE_FINDING_ACTIONS.outOfValidity("cClassTrib", competence),
        },
        lc214Article,
      ),
    );
  }
  return findings;
}
