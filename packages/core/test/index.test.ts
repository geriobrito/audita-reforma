import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CORE_VERSION, getLoadedManifest } from "../src/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CORE_PKG = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"),
) as { version: string };

describe("@audita-reforma/core", () => {
  it("exposes version metadata matching package.json and reads the official data manifest", () => {
    const manifest = getLoadedManifest();

    expect(CORE_VERSION).toBe(CORE_PKG.version);
    expect(manifest.schemaVersion).toBe(2);
    expect(manifest.entries.length).toBeGreaterThan(0);
  });
});
