import { describe, expect, it } from "vitest";
import { CORE_VERSION } from "@audita-reforma/core";
import { getAppSummary } from "../src/summary";

describe("@audita-reforma/web", () => {
  it("displays the core version in the app summary", () => {
    const summary = getAppSummary();

    expect(summary).toContain("Audita Reforma");
    expect(summary).toContain(CORE_VERSION);
  });
});
