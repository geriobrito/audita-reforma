import { describe, expect, it } from "vitest";
import { auditNfseXml } from "../src/index.js";
import { buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

/** Achados da CR102 e da CR103 da nota. */
const codeFindings = (options: NfseOptions) =>
  auditNfseXml(buildNfse(options)).findings.filter(({ ruleCode }) =>
    ["CR102", "CR103"].includes(ruleCode),
  );

describe("CR102 — CST da NFS-e", () => {
  it.each(["1.01", "1.02"] as const)("aceita o CST 000 no leiaute %s", (layout) => {
    expect(codeFindings({ layout })).toEqual([]);
  });

  it("aponta CST que não existe e indica o do cClassTrib", () => {
    const [finding, mismatch] = codeFindings({ cst: "999" });
    expect(finding).toMatchObject({
      ruleCode: "CR102",
      severity: "error",
      itemNumber: null,
      field: "IBSCBS.CST",
      found: "999",
    });
    expect(finding?.action).toContain("a tabela indica o CST 000");
    expect(mismatch).toMatchObject({ ruleCode: "CR103" });
    expect(mismatch?.action).toContain("corrija o CST para 000");
  });

  it("aponta CST ausente", () => {
    expect(codeFindings({ cst: null })).toMatchObject([{ ruleCode: "CR102", found: "ausente" }]);
  });

  it("aponta CST e cClassTrib ausentes quando só há o grupo calculado", () => {
    expect(codeFindings({ declared: false, purpose: "0" }).map(({ found }) => found)).toEqual([
      "ausente",
      "ausente",
    ]);
  });
});

describe("CR103 — cClassTrib da NFS-e", () => {
  it("aponta código que não existe, com os admitidos pelo CST", () => {
    const [finding] = codeFindings({ cClassTrib: "000999" });
    expect(finding).toMatchObject({ ruleCode: "CR103", field: "IBSCBS.cClassTrib" });
    expect(finding?.action).toMatch(/Para o CST 000, os admitidos na NFS-e são 000001 e \d{6}\./);
  });

  it("aponta código de outro CST e cita a regra E0959", () => {
    const [finding] = codeFindings({ cst: "000", cClassTrib: "200028" });
    expect(finding).toMatchObject({ expected: "CST 200 para cClassTrib 200028", found: "CST 000" });
    expect(finding?.rejection?.code).toBe("E0959");
    expect(finding?.legalBasis.technicalNote).toContain("E0958 e E0959");
  });

  it("aponta código que a tabela não admite na NFS-e e cita a regra E0958", () => {
    const [finding, ...others] = codeFindings({ cst: "000", cClassTrib: "000002" });
    expect(others).toEqual([]);
    expect(finding?.message).toContain("não é permitido na NFS-e");
    expect(finding?.rejection?.code).toBe("E0958");
  });

  it("usa a data de competência para conferir a vigência", () => {
    const findingsAt = (competence: string) =>
      codeFindings({ cst: "220", cClassTrib: "220001", competence });
    expect(findingsAt("2026-12-15")).toMatchObject([
      { severity: "error", message: expect.stringContaining("não é permitido na NFS-e") },
      {
        severity: "warning",
        message: expect.stringMatching(
          /fora de vigência na data de competência, 15\/12\/2026.*É aviso, e não erro/,
        ),
      },
    ]);
    expect(findingsAt("2026-01-01")).toHaveLength(1);
  });

  it("aponta código ausente", () => {
    expect(codeFindings({ cClassTrib: null })).toMatchObject([
      { ruleCode: "CR103", found: "ausente" },
    ]);
  });

  it("não repete código fora do formato oficial", () => {
    const hostile = "&lt;img src=x&gt;";
    const findings = codeFindings({ cst: hostile, cClassTrib: hostile });
    expect(findings).toHaveLength(2);
    expect(JSON.stringify(findings)).not.toContain("img");
  });
});
