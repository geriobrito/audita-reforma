import { describe, expect, it } from "vitest";
import { CORE_VERSION, getLoadedManifest } from "../src/index.js";

describe("@audita-reforma/core", () => {
  it("exposes version metadata and reads the official data manifest", () => {
    const manifest = getLoadedManifest();

    expect(CORE_VERSION).toBe("0.1.0");
    expect(manifest.schemaVersion).toBe(2);
    expect(manifest.entries.length).toBeGreaterThan(0);
  });
});
