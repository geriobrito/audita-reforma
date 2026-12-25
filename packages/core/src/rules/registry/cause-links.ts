import type { AuditFinding, AuditNotice, SpecialIbsCbsGroup } from "../../types.js";
import { getRuleEntryId } from "./create.js";
import type { FindingId, RuleEntryId } from "./create.js";
import type { SliceCondition } from "./nfe-findings.js";
import type { NfseSliceCondition } from "./nfse-findings.js";

/**
 * Ocorrências que nascem da mesma causa, no mesmo item. Repete em formato leve o `relatedTo` do
 * registro, que o código em execução não importa; um teste confronta os dois.
 */

type SpecialGroupKey = `NFE.specialGroup:${SpecialIbsCbsGroup}`;
export type CauseKey = RuleEntryId | SpecialGroupKey;

export interface CauseLink {
  /** Descreve o fato, sem dizer qual dado está errado. */
  readonly title: string;
  /** Ocorrências que se juntam a esta. */
  readonly related: readonly CauseKey[];
}

const NFE_SLICES = ["CR004.gCBS", "CR005.gIBSUF", "CR005.gIBSMun"] as const;
const NFSE_SLICES = ["CR104.gCBS", "CR105.gIBSUF", "CR105.gIBSMun"] as const;

interface SliceLink {
  readonly title: string;
  /** O valor do imposto é recalculado sem esta falha, então também diverge. */
  readonly reachesValue: boolean;
  /** As três parcelas seguem o mesmo CST e cClassTrib: a mesma falha nelas é uma causa só. */
  readonly joinsSlices: boolean;
}

const REDUCTION_LINKS = {
  missingReduction: {
    title: "Redução de alíquota ausente",
    reachesValue: true,
    joinsSlices: true,
  },
  undueReduction: {
    title: "Redução de alíquota não admitida pelo CST",
    reachesValue: true,
    joinsSlices: true,
  },
  wrongReduction: {
    title: "Redução de alíquota diferente da tabela oficial",
    reachesValue: true,
    joinsSlices: true,
  },
  wrongEffectiveRate: {
    title: "Alíquota efetiva diferente da recalculada",
    reachesValue: true,
    joinsSlices: false,
  },
} as const satisfies Record<Exclude<NfseSliceCondition, "value">, SliceLink>;

const SLICE_LINKS: Readonly<Record<Exclude<SliceCondition, "value">, SliceLink>> = {
  ...REDUCTION_LINKS,
  // Sem gDif, o imposto não é recalculado: não há valor para juntar.
  missingDeferral: { title: "Diferimento ausente", reachesValue: false, joinsSlices: true },
  undueDeferral: {
    title: "Diferimento não admitido pelo CST",
    reachesValue: true,
    joinsSlices: true,
  },
  wrongDeferral: {
    title: "Valor do diferimento diferente do recalculado",
    reachesValue: true,
    joinsSlices: false,
  },
  refund: {
    title: "Devolução de tributo proibida na NF-e",
    reachesValue: true,
    joinsSlices: true,
  },
};

function buildSliceLinks(
  slices: readonly string[],
  links: Readonly<Record<string, SliceLink>>,
): readonly (readonly [CauseKey, CauseLink])[] {
  return slices.flatMap((slice) =>
    Object.entries(links).map(([condition, { title, reachesValue, joinsSlices }]) => {
      // Os ids seguem `${parcela}.${condição}`; o teste confere que todos existem no registro.
      const id = (name: string, of: string) => `${name}.${of}` as CauseKey;
      const related = [
        ...(reachesValue ? [id(slice, "value")] : []),
        ...(joinsSlices
          ? slices.filter((other) => other !== slice).map((other) => id(other, condition))
          : []),
      ];
      return [id(slice, condition), { title, related }] as const;
    }),
  );
}

type UndueGroupId = Exclude<Extract<FindingId, `CR001.undue.${string}`>, "CR001.undue.gIBSCBS">;

function linkUndueGroup(group: SpecialIbsCbsGroup): CauseLink {
  return {
    title: `Grupo ${group} informado sem previsão`,
    related: [`NFE.specialGroup:${group}`],
  };
}

const UNDUE_GROUP_LINKS: Readonly<Record<UndueGroupId, CauseLink>> = {
  "CR001.undue.gIBSCBSMono": linkUndueGroup("gIBSCBSMono"),
  "CR001.undue.gTransfCred": linkUndueGroup("gTransfCred"),
  "CR001.undue.gAjusteCompet": linkUndueGroup("gAjusteCompet"),
  "CR001.undue.gCredPresIBSZFM": linkUndueGroup("gCredPresIBSZFM"),
  "CR001.undue.gTribRegular": linkUndueGroup("gTribRegular"),
  "CR001.undue.gEstornoCred": linkUndueGroup("gEstornoCred"),
  "CR001.undue.gTribCompraGov": linkUndueGroup("gTribCompraGov"),
};

const OTHER_LINKS: Readonly<Partial<Record<FindingId, CauseLink>>> = {
  "CR001.missing.gTribSN": {
    title: "Grupo do Simples Nacional (gTribSN) ausente",
    related: ["CR001.unexpectedRegularGroup"],
  },
  "CR002.missing": {
    title: "CST ausente",
    related: ["CR003.missing", "CR001.simplesUnknownCst"],
  },
  "CR002.unknown": {
    title: "CST fora da tabela oficial",
    related: ["CR003.unknown", "CR003.otherCst", "CR001.simplesUnknownCst"],
  },
  "CR003.missing": { title: "cClassTrib ausente", related: [] },
  "CR003.unknown": { title: "cClassTrib fora da tabela oficial", related: [] },
  "CR003.otherCst": { title: "cClassTrib de outro CST", related: [] },
  "CR005.vIBS": {
    title: "Total do IBS do item diferente da soma das parcelas",
    related: ["CR005.unknownPresumedCredit"],
  },
  "CR007.regularTaxation": {
    title: "Alíquota do item diferente de zero com tributação regular",
    related: ["CR007.regularTaxationRate"],
  },
  "CR102.missing": { title: "CST ausente", related: ["CR103.missing"] },
  "CR102.unknown": {
    title: "CST fora da tabela oficial",
    related: ["CR103.unknown", "CR103.otherCst"],
  },
  "CR103.missing": { title: "cClassTrib ausente", related: [] },
  "CR103.unknown": { title: "cClassTrib fora da tabela oficial", related: [] },
  "CR103.otherCst": { title: "cClassTrib de outro CST", related: [] },
};

export const CAUSE_LINKS: ReadonlyMap<CauseKey, CauseLink> = new Map<CauseKey, CauseLink>([
  ...buildSliceLinks(NFE_SLICES, SLICE_LINKS),
  ...buildSliceLinks(NFSE_SLICES, REDUCTION_LINKS),
  ...(Object.entries({ ...UNDUE_GROUP_LINKS, ...OTHER_LINKS }) as [CauseKey, CauseLink][]),
]);

/**
 * Chave da ocorrência para achar as ligações; undefined quando ela não saiu dos construtores do
 * registro (copiada ou lida de um arquivo). O aviso de grupo especial leva o nome do grupo.
 */
export function getCauseKey(occurrence: AuditFinding | AuditNotice): CauseKey | undefined {
  const id = getRuleEntryId(occurrence);
  return id === "NFE.specialGroup" && "group" in occurrence
    ? (`NFE.specialGroup:${occurrence.group}` as SpecialGroupKey)
    : id;
}
