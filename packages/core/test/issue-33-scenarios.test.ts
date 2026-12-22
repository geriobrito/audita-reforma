import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, "../../../fixtures");

/** Uma fixture por cenário da issue #33: achados ("regra campo") e avisos (grupo) esperados. */
const SCENARIOS: ReadonlyArray<{
  readonly fixture: string;
  readonly findings: readonly string[];
  readonly notices: readonly string[];
}> = [
  { fixture: "nfe-grupo-nao-reconhecido", findings: [], notices: ["naoReconhecido"] },
];

describe("cenários da issue #33 com fixtures sintéticas", () => {
  it.each(SCENARIOS)("$fixture", ({ fixture, findings, notices }) => {
    const xml = fs.readFileSync(path.join(FIXTURES_DIR, `${fixture}.xml`), "utf8");
    const result = auditNfeXml(xml);
    expect(result.findings.map((item) => `${item.ruleCode} ${item.field}`)).toEqual(findings);
    expect(result.notices.map((item) => item.group)).toEqual(notices);
  });
});
