import { describe, expect, it } from "vitest";
import { CORE_VERSION } from "@audita-reforma/core";
import { formatCliBanner } from "../src/banner.js";

describe("@audita-reforma/cli", () => {
  it("formats the initial banner using the core version", () => {
    const banner = formatCliBanner();

    expect(banner).toContain(`v${CORE_VERSION}`);
    expect(banner).toContain("Audita Reforma CLI");
  });
});
