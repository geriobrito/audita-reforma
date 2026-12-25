import { DATA_MANIFEST as TABLE_MANIFEST } from "./generated/manifest.js";
import { LEGAL_ACTS } from "./legal-acts.js";
import { LEGAL_EXCERPTS } from "./nbs-lists.js";
import type { DataManifest, DataManifestEntry, SourcedRecord } from "./types.js";

export const DATA_MANIFEST: DataManifest = {
  ...TABLE_MANIFEST,
  legalActs: LEGAL_ACTS,
  legalExcerpts: LEGAL_EXCERPTS,
};

const MANIFEST_BY_ID = new Map<string, DataManifestEntry>(
  DATA_MANIFEST.entries.map((entry) => [entry.id, entry]),
);

export function getManifest(): DataManifest {
  return DATA_MANIFEST;
}

export function getSourceById(sourceId: string): DataManifestEntry | undefined {
  return MANIFEST_BY_ID.get(sourceId);
}

export function getRecordProvenance(record: SourcedRecord): DataManifestEntry {
  const entry = MANIFEST_BY_ID.get(record.sourceId);
  if (!entry) {
    throw new Error(`Fonte não encontrada no manifesto para sourceId="${record.sourceId}".`);
  }
  return entry;
}
