export interface DataManifestEntry {
  readonly id: string;
  readonly source: string;
  readonly referenceDate: string;
  readonly sha256: string;
}

export interface DataManifest {
  readonly schemaVersion: 1;
  readonly entries: readonly DataManifestEntry[];
}

export const EMPTY_MANIFEST: DataManifest = {
  schemaVersion: 1,
  entries: [],
};

export function getManifest(): DataManifest {
  return EMPTY_MANIFEST;
}
