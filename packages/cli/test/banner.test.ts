import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { CORE_VERSION } from "@audita-reforma/core";
import { formatCliBanner } from "../src/banner.js";
import { CLI_VERSION } from "../src/runner.js";

describe("@audita-reforma/cli", () => {
  it("formats the initial banner using the core version", () => {
    const banner = formatCliBanner();

    expect(banner).toContain(`v${CORE_VERSION}`);
    expect(banner).toContain("Audita Reforma CLI");
  });

  it("reports the package.json version", () => {
    const { version } = JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };

    expect(CLI_VERSION).toBe(version);
  });
});
