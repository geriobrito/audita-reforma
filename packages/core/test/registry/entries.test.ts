import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CoreError, auditNfseXml, auditXml } from "../../src/index.js";
import type { AuditResult } from "../../src/index.js";
import { getRuleEntryId } from "../../src/rules/registry/create.js";
import { NFE_FINDINGS } from "../../src/rules/registry/nfe-findings.js";
import { NFE_NOTICES } from "../../src/rules/registry/nfe-notices.js";
import { NFSE_FINDINGS } from "../../src/rules/registry/nfse-findings.js";
import { NFSE_NOTICES } from "../../src/rules/registry/nfse-notices.js";
import { NT_RULES } from "../../src/rules/registry/nt-rules.js";
import { OPEN_DECISIONS } from "../../src/rules/registry/open-decisions.js";
import type { OpenDecision } from "../../src/rules/registry/open-decisions.js";
import { SOURCES } from "../../src/rules/registry/sources.js";
import type { FindingEntry, NoticeEntry, SourceRef } from "../../src/rules/registry/types.js";
import type { EntryPeriodId } from "../../src/rules/registry/windows.js";

type Entry = FindingEntry<EntryPeriodId> | NoticeEntry<EntryPeriodId>;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const FINDINGS: Readonly<Record<string, Entry>> = { ...NFE_FINDINGS, ...NFSE_FINDINGS };
const NOTICES: Readonly<Record<string, Entry>> = { ...NFE_NOTICES, ...NFSE_NOTICES };
const ENTRIES: Readonly<Record<string, Entry>> = { ...FINDINGS, ...NOTICES };

const listRefs = ({ sources }: Entry): readonly SourceRef[] =>
  sources.filter((source) => "source" in source);
const covers = (entry: Entry, topic: OpenDecision["covers"][number]): boolean =>
  (entry.openDecisions ?? []).some((id) =>
    (OPEN_DECISIONS[id] as OpenDecision).covers.includes(topic),
  );

const ntRules: readonly { readonly rejection: string; readonly production: unknown }[] =
  Object.values(NT_RULES);
/** Rejeição que atua na autorização. A do Anexo I da NFS-e não tem data conhecida (decisão G8). */
function isActiveRejection({ source, rejection }: SourceRef): boolean {
  return (
    rejection !== undefined &&
    (source === "nfseAnnexI" ||
      ntRules.some((rule) => rule.rejection === rejection && typeof rule.production === "string"))
  );
}

/** Lei, resolução ou ato conjunto que trata do campo, ou rejeição ativa. */
const isAuthority = (ref: SourceRef): boolean =>
  (ref.isGeneral !== true &&
    ["law", "resolution", "jointAct"].includes(SOURCES[ref.source].kind)) ||
  isActiveRejection(ref);

describe.each(Object.entries(ENTRIES))("registro: %s", (_id, entry) => {
  it("tem fonte ou lacuna com motivo, contexto, campos e título", () => {
    expect(entry.title).toMatch(/\S/);
    expect(entry.regimes.length).toBeGreaterThan(0);
    expect(entry.fields.length).toBeGreaterThan(0);
    expect(entry.sources.length).toBeGreaterThan(0);
    for (const source of entry.sources) {
      if ("gap" in source) {
        expect(source.gap.length).toBeGreaterThan(20);
      } else {
        expect(SOURCES).toHaveProperty(source.source);
        expect(source.item).toMatch(/\S/);
      }
    }
  });

  it("vigência oficial e aplicada só diferem com decisão aberta", () => {
    const { official, applied } = entry.validity;
    if (typeof official === "object" && "unknown" in official) {
      expect(official.unknown.length).toBeGreaterThan(20);
      expect(covers(entry, "validity")).toBe(true);
    } else if (JSON.stringify(official) !== JSON.stringify(applied)) {
      expect(covers(entry, "validity")).toBe(true);
    }
  });

  it("aponta só para entradas do mesmo documento", () => {
    for (const related of entry.relatedTo ?? []) {
      expect(ENTRIES[related]?.document).toBe(entry.document);
    }
  });
});

describe("registro: regras gerais", () => {
  it("erro sem lei, ato, resolução ou rejeição ativa tem decisão aberta", () => {
    const withoutAuthority = Object.entries(FINDINGS).filter(
      ([, entry]) => !listRefs(entry).some(isAuthority),
    );
    expect(
      withoutAuthority.filter(([, entry]) => !covers(entry, "missingAuthority")).map(([id]) => id),
    ).toEqual([]);
    // A lista só muda de propósito: cada linha é um erro que aguarda decisão do mantenedor.
    expect(withoutAuthority.map(([id]) => id)).toEqual([
      "CR001.undueIbsCbs",
      "CR002.missing",
      "CR002.expired",
      "CR003.missing",
      "CR003.expired",
      "CR006.IBSCBSTot.vBCIBSCBS",
      "CR006.IBSCBSTot.gIBS.vCredPresCondSus",
      "CR006.IBSCBSTot.gCBS.vCredPresCondSus",
      "CR102.missing",
      "CR102.unknown",
      "CR102.expired",
      "CR103.missing",
      "CR103.expired",
    ]);
  });

  it("erro da NFS-e não se apoia só no Anexo I, que não tem data de produção", () => {
    const annexOnly = Object.entries<Entry>(NFSE_FINDINGS).filter(
      ([, entry]) =>
        entry.outcome === "error" &&
        !listRefs(entry).some((ref) => ref.isGeneral !== true && ref.source !== "nfseAnnexI"),
    );
    expect(annexOnly.map(([id]) => id)).toEqual([]);
  });

  it("a lista de lacunas só muda de propósito", () => {
    const withGap = Object.entries(ENTRIES).filter(([, { sources }]) =>
      sources.some((source) => "gap" in source),
    );
    expect(withGap.map(([id]) => id)).toEqual([
      "CR002.missing",
      "CR002.expired",
      "CR003.missing",
      "CR003.expired",
      "CR006.IBSCBSTot.vBCIBSCBS",
      "CR006.IBSCBSTot.gIBS.vCredPresCondSus",
      "CR006.IBSCBSTot.gCBS.vCredPresCondSus",
      "CR102.missing",
      "CR102.unknown",
      "CR102.expired",
      "CR103.missing",
      "CR103.expired",
      "NFE.specialGroup",
      "NFE.monophasicTotal",
      "NFE.deferralRate",
      "CR001.fuelProduct",
      "CR001.hybridPostponed",
      "CR001.simplesValues",
      "CR001.simplesUntaxedCst",
      "CR001.hybridBase",
      "CR007.govReductionUnpublished",
      "CR007.unpublishedRate",
      "NFSE.mei",
      "NFSE.competenceAfter2026",
      "NFSE.divergentTables",
      "NFSE.nominalRate",
      "NFSE.deferral",
      "NFSE.partialNbsList",
      "NFSE.disputedNbs",
    ]);
  });

  it("toda decisão aberta está em pelo menos uma entrada", () => {
    const used = new Set(Object.values(ENTRIES).flatMap(({ openDecisions = [] }) => openDecisions));
    expect([...used].sort()).toEqual(Object.keys(OPEN_DECISIONS).sort());
  });

  it("os códigos são os do catálogo do site", () => {
    const catalog = fs.readFileSync(
      path.join(ROOT, "apps/web/src/components/RulesSection.tsx"),
      "utf8",
    );
    const published = [...catalog.matchAll(/code: "(CR\d{3})"/g)].map(([, code]) => code);
    const registered = new Set(Object.keys(FINDINGS).map((id) => id.slice(0, id.indexOf("."))));
    expect([...registered].sort()).toEqual([...published].sort());
  });

  it("toda ocorrência das fixtures tem uma entrada do próprio documento", () => {
    const directory = path.join(ROOT, "fixtures");
    let occurrences = 0;
    for (const name of fs.readdirSync(directory).filter((file) => file.endsWith(".xml"))) {
      const isNfse = name.startsWith("nfse-");
      const xml = fs.readFileSync(path.join(directory, name), "utf8");
      let result: AuditResult;
      try {
        result = isNfse ? auditNfseXml(xml) : auditXml(xml);
      } catch (error) {
        // Arquivo recusado na leitura não gera ocorrência.
        expect(error, name).toBeInstanceOf(CoreError);
        continue;
      }
      for (const occurrence of [...result.findings, ...result.notices]) {
        const id = getRuleEntryId(occurrence);
        expect(id, name).toBeDefined();
        expect(ENTRIES[id!]?.document, name).toBe(isNfse ? "NFS-e" : "NF-e");
        occurrences += 1;
      }
    }
    expect(occurrences).toBeGreaterThan(100);
  });
});
