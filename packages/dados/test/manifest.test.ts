import { describe, expect, it } from "vitest";
import { EMPTY_MANIFEST, getManifest } from "../src/index.js";

describe("@audita-reforma/dados", () => {
  it("exports an empty versioned manifest with no invented fiscal data", () => {
    const manifest = getManifest();

    expect(manifest).toBe(EMPTY_MANIFEST);
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.entries).toEqual([]);
  });
});
