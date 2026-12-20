import { describe, expect, it } from "vitest";
import { CORE_VERSION, getLoadedManifest } from "../src/index.js";

describe("@audita-reforma/core", () => {
  it("exposes version metadata and reads the data manifest", () => {
    expect(CORE_VERSION).toBe("0.1.0");
    expect(getLoadedManifest().schemaVersion).toBe(1);
    expect(getLoadedManifest().entries).toEqual([]);
  });
});
