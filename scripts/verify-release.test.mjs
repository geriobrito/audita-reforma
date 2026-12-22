import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  isValidSemver,
  isVersionAtLeast,
  verifyLocalPackageVersions,
  verifyVersionAbsentOnRegistry,
} from "./verify-release.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

describe("scripts/verify-release.mjs", () => {
  it("valida formato SemVer e comparação de versão mínima do npm (>= 11.5.1)", () => {
    expect(isValidSemver("0.1.1")).toBe(true);
    expect(isValidSemver("1.2.3-rc.1")).toBe(true);
    expect(isValidSemver("0.1.1; rm -rf /")).toBe(false);
    expect(isValidSemver("v0.1.1")).toBe(false);
    expect(isValidSemver("")).toBe(false);

    expect(isVersionAtLeast("11.5.0", "11.5.1")).toBe(false);
    expect(isVersionAtLeast("10.9.2", "11.5.1")).toBe(false);
    expect(isVersionAtLeast("11.5.1", "11.5.1")).toBe(true);
    expect(isVersionAtLeast("11.6.0", "11.5.1")).toBe(true);
    expect(isVersionAtLeast("12.0.0", "11.5.1")).toBe(true);
  });

  it("confirma que os 3 pacotes publicáveis do monorepo estão alinhados na mesma versão", () => {
    const dadosPkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "packages/dados/package.json"), "utf8"),
    );
    expect(() => verifyLocalPackageVersions(REPO_ROOT, dadosPkg.version)).not.toThrow();
    expect(() => verifyLocalPackageVersions(REPO_ROOT, "9.9.9")).toThrow(/Versão divergente/);
    expect(() => verifyLocalPackageVersions(REPO_ROOT, "invalida")).toThrow(/Versão alvo inválida/);
  });

  it("aborta quando a versão já existe no registro npm ou quando o registro falha", async () => {
    const fakeFetchExists = async () =>
      new Response(JSON.stringify({ versions: { "0.1.0": {}, "0.1.1": {} } }), { status: 200 });
    await expect(
      verifyVersionAbsentOnRegistry("@audita-reforma/dados", "0.1.1", fakeFetchExists),
    ).rejects.toThrow(/já existe no npm/);

    const fakeFetchAbsent = async () =>
      new Response(JSON.stringify({ versions: { "0.1.0": {} } }), { status: 200 });
    await expect(
      verifyVersionAbsentOnRegistry("@audita-reforma/dados", "0.1.1", fakeFetchAbsent),
    ).resolves.toEqual({ exists: false });

    const fakeFetchNotFound = async () => new Response("Not Found", { status: 404 });
    await expect(
      verifyVersionAbsentOnRegistry("@audita-reforma/dados", "0.1.1", fakeFetchNotFound),
    ).resolves.toEqual({ exists: false });

    const fakeFetchError = async () => new Response("Server Error", { status: 503 });
    await expect(
      verifyVersionAbsentOnRegistry("@audita-reforma/dados", "0.1.1", fakeFetchError),
    ).rejects.toThrow(/HTTP 503/);
  });
});
