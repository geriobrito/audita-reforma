import { DATA_MANIFEST } from "./generated/manifest.js";
import type { DataManifest, DataManifestEntry, SourcedRecord } from "./types.js";

const MANIFEST_BY_ID = new Map<string, DataManifestEntry>(
  DATA_MANIFEST.entries.map((entry) => [entry.id, entry]),
);

export { DATA_MANIFEST };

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
