import { describe, expect, it } from "vitest";
import { scanStagedDiff } from "./check-secrets.mjs";

function makeDiff(filePath, addedLines) {
  return [
    `diff --git a/${filePath} b/${filePath}`,
    `+++ b/${filePath}`,
    `@@ -0,0 +1,${addedLines.length} @@`,
    ...addedLines.map((line) => `+${line}`),
  ].join("\n");
}

describe("scripts/check-secrets.mjs", () => {
  it("detects a private key block in staged diff", () => {
    const header = ["-----BEGIN ", "RSA PRIVATE KEY-----"].join("");
    const diff = makeDiff("config/key.txt", [header, "MIIEpAIBAAKCAQEA"]);

    const findings = scanStagedDiff(diff, ["config/key.txt"]);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.ruleId).toBe("private-key");
    expect(findings[0]?.file).toBe("config/key.txt");
    expect(findings[0]?.line).toBe(1);
  });

  it("detects known service tokens (GitHub and AWS)", () => {
    const ghToken = ["ghp", "_", "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8"].join("");
    const awsKey = ["AKIA", "1234567890ABCDEF"].join("");
    const diff = makeDiff("src/auth.ts", [
      `const token = "${ghToken}";`,
      `const aws = "${awsKey}";`,
    ]);

    const findings = scanStagedDiff(diff, ["src/auth.ts"]);

    expect(findings.map((item) => item.ruleId)).toEqual(["github-token", "aws-access-key"]);
  });

  it("detects hardcoded passwords and env secrets", () => {
    const jsLine = ["const ", "password", ' = "', "S3nhaForte!2026", '";'].join("");
    const envLine = ["DB_", "PASSWORD", "=", "Producao987654"].join("");
    const diff = makeDiff("src/db.ts", [jsLine, envLine]);

    const findings = scanStagedDiff(diff, ["src/db.ts"]);

    expect(findings.map((item) => item.ruleId)).toEqual([
      "hardcoded-secret",
      "env-hardcoded-secret",
    ]);
  });

  it("blocks forbidden sensitive filenames while allowing .env.example and pinned public CA bundle", () => {
    const blocked = scanStagedDiff("", [".env", "certificados/empresa.pfx", "outro/cert.pem"]);
    const allowed = scanStagedDiff(
      makeDiff("packages/dados/certs/isrg-roots.pem", ["-----BEGIN CERTIFICATE-----"]),
      [".env.example", "packages/dados/certs/isrg-roots.pem"],
    );
    const privateKeyInCaFile = scanStagedDiff(
      makeDiff("packages/dados/certs/isrg-roots.pem", [
        ["-----BEGIN ", "PRIVATE KEY-----"].join(""),
      ]),
      ["packages/dados/certs/isrg-roots.pem"],
    );

    expect(blocked.map((item) => item.ruleId)).toEqual([
      "env-file",
      "sensitive-extension",
      "sensitive-extension",
    ]);
    expect(allowed).toEqual([]);
    expect(privateKeyInCaFile.map((item) => item.ruleId)).toEqual(["private-key"]);
  });

  it("allows safe placeholders and clean diffs", () => {
    const diff = makeDiff("src/config.ts", [
      'const password = "${DB_PASSWORD}";',
      'const apiKey = "your_api_key_here";',
      'const secret = "changeme";',
      "export const appName = 'Audita Reforma';",
    ]);

    const findings = scanStagedDiff(diff, ["src/config.ts"]);

    expect(findings).toEqual([]);
  });

  it("returns no findings on an empty diff", () => {
    expect(scanStagedDiff("", [])).toEqual([]);
  });
});
