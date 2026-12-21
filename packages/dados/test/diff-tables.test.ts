import { describe, expect, it } from "vitest";
import { diffTableRecords, formatUpdatePrBody } from "../scripts/diff-tables.mjs";

describe("packages/dados/scripts/diff-tables.mjs", () => {
  it("detecta códigos incluídos, removidos e alterados (inclusive campos aninhados)", () => {
    const before = [
      {
        code: "000001",
        name: "Tributação integral",
        reductionIbsBps: 0,
        validity: { start: "2026-01-01", end: null },
        flags: { presumedCredit: false },
      },
      {
        code: "220001",
        name: "Incorporação encerrada",
        reductionIbsBps: 0,
        validity: { start: "2026-01-01", end: "2026-01-01" },
        flags: { presumedCredit: false },
      },
    ];

    const after = [
      {
        code: "000001",
        name: "Tributação integral",
        reductionIbsBps: 3000,
        validity: { start: "2026-01-01", end: "2027-12-31" },
        flags: { presumedCredit: true },
      },
      {
        code: "999999",
        name: "Novo código sintético de teste",
        reductionIbsBps: 6000,
        validity: { start: "2027-01-01", end: null },
        flags: { presumedCredit: false },
      },
    ];

    const diff = diffTableRecords(before, after);

    expect(diff.hasChanges).toBe(true);
    expect(diff.added).toEqual([{ code: "999999", label: "Novo código sintético de teste" }]);
    expect(diff.removed).toEqual([{ code: "220001", label: "Incorporação encerrada" }]);
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0]?.code).toBe("000001");
    expect(diff.changed[0]?.fields.map((f: { path: string }) => f.path)).toEqual([
      "flags.presumedCredit",
      "reductionIbsBps",
      "validity.end",
    ]);
  });

  it("retorna hasChanges=false quando os registros são idênticos", () => {
    const records = [{ code: "000", description: "Tributação integral" }];
    const diff = diffTableRecords(records, records);

    expect(diff.hasChanges).toBe(false);
    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual([]);
    expect(diff.changed).toEqual([]);
  });

  it("gera corpo de PR legível com hashes, diff de códigos e instrução de fechar/reabrir PR", () => {
    const beforeManifest = {
      schemaVersion: 2,
      entries: [
        {
          id: "nfe-it-2025-002-v1.71-cst",
          table: "cst",
          documentVersion: "IT 2025.002 v1.71",
          publishedAt: "2026-10-30",
          filename: "Tabela IT 2025.002 v.1.71 - cClassTrib.xlsx",
          sourceUrl: "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=Lt6DZCZap0g=",
          recordCount: 18,
          sourceSha256: "a".repeat(64),
          datasetSha256: "b".repeat(64),
        },
        {
          id: "nfe-it-2025-002-v1.71-cclasstrib",
          table: "cClassTrib",
          documentVersion: "IT 2025.002 v1.71",
          publishedAt: "2026-10-30",
          filename: "Tabela IT 2025.002 v.1.71 - cClassTrib.xlsx",
          sourceUrl: "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=Lt6DZCZap0g=",
          recordCount: 173,
          sourceSha256: "a".repeat(64),
          datasetSha256: "c".repeat(64),
        },
      ],
    };

    const afterManifest = {
      schemaVersion: 2,
      entries: [
        {
          ...beforeManifest.entries[0],
          sourceSha256: "d".repeat(64),
        },
        {
          ...beforeManifest.entries[1],
          recordCount: 174,
          sourceSha256: "d".repeat(64),
          datasetSha256: "e".repeat(64),
        },
      ],
    };

    const body = formatUpdatePrBody({
      beforeManifest,
      afterManifest,
      tableDiffs: {
        cst: { added: [], removed: [], changed: [], hasChanges: false },
        cClassTrib: {
          added: [{ code: "200099", label: "Novo enquadramento teste" }],
          removed: [{ code: "220003", label: "Alienacao encerrada" }],
          changed: [
            {
              code: "000001",
              label: "Tributacao integral",
              fields: [{ path: "validity.end", before: null, after: "2027-12-31" }],
            },
          ],
          hasChanges: true,
        },
        cCredPres: { added: [], removed: [], changed: [], hasChanges: false },
      },
    });

    expect(body).toContain("feche e reabra este PR");
    expect(body).toContain("a".repeat(64));
    expect(body).toContain("d".repeat(64));
    expect(body).toContain("e".repeat(64));
    expect(body).toContain("`200099` — Novo enquadramento teste");
    expect(body).toContain("`220003` — Alienacao encerrada");
    expect(body).toContain('`validity.end`: null → "2027-12-31"');
    expect(body).toContain("Checklist obrigatório");
  });
});
