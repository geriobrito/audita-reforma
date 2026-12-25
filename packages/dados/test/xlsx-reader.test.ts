import { describe, expect, it } from "vitest";
import {
  canonicalStringify as scriptCanonicalStringify,
  parseExcelDate,
  parseExcelFractionCellToBps,
  parsePercentToBps,
} from "../scripts/parsers.mjs";
import { assertSafeXml, readZipEntries } from "../scripts/xlsx-reader.mjs";
import { canonicalStringify as runtimeCanonicalStringify } from "../src/index.js";
import { buildStoredOrDeflatedZip } from "./xlsx-builder.js";

describe("packages/dados/scripts — segurança OOXML e parsers exatos", () => {
  it("rejeita caminhos com travessia de diretório (zip slip)", () => {
    const zip = buildStoredOrDeflatedZip([
      { name: "../malicioso.xml", content: Buffer.from("<ok/>") },
    ]);

    expect(() => readZipEntries(zip)).toThrow(/zip slip/i);
  });

  it("rejeita razão de compressão abusiva (zip bomb)", () => {
    const bombContent = Buffer.alloc(200_000, 0x41);
    const zip = buildStoredOrDeflatedZip([
      { name: "xl/worksheets/sheet1.xml", content: bombContent, deflate: true },
    ]);

    expect(() =>
      readZipEntries(zip, {
        maxArchiveBytes: 1_000_000,
        maxEntryBytes: 1_000_000,
        maxTotalUncompressedBytes: 1_000_000,
        maxEntries: 10,
        maxCompressionRatio: 50,
      }),
    ).toThrow(/zip bomb/i);
  });

  it("rejeita DTD e entidades externas (proteção XXE)", () => {
    expect(() =>
      assertSafeXml('<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><a/>'),
    ).toThrow(/XXE/i);
  });

  it("normaliza artefatos de float do Excel em cCredPres para pontos-base inteiros exatos", () => {
    expect(parseExcelFractionCellToBps({ type: "", value: "7.0000000000000007E-2" })).toBe(700);
    expect(parseExcelFractionCellToBps({ type: "", value: "7.4999999999999997E-2" })).toBe(750);
    expect(parseExcelFractionCellToBps({ type: "s", value: "pAliqCalculadaCBS" })).toBeNull();
    expect(parseExcelFractionCellToBps({ type: "s", value: "pAliqEfet * 50%" })).toBeNull();
    expect(parseExcelFractionCellToBps({ type: "", value: "" })).toBeNull();
  });

  it("converte percentuais e datas seriais do Excel sem perda de precisão", () => {
    expect(parsePercentToBps("0")).toBe(0);
    expect(parsePercentToBps("60")).toBe(6000);
    expect(parsePercentToBps("7,5")).toBe(750);
    expect(parsePercentToBps("100")).toBe(10_000);
    expect(() => parsePercentToBps("100.01")).toThrow();

    expect(parseExcelDate("46023")).toBe("2026-01-01");
    expect(parseExcelDate("46388")).toBe("2027-01-01");
    expect(parseExcelDate("47119")).toBe("2029-01-01");
    expect(parseExcelDate("")).toBeNull();
  });

  it("mantém a serialização canônica idêntica entre runtime e script de importação", () => {
    const sample = { z: 1, a: [{ d: "x", b: true }, null] };
    expect(scriptCanonicalStringify(sample)).toBe(runtimeCanonicalStringify(sample));
    expect(runtimeCanonicalStringify(sample)).toBe('{"a":[{"b":true,"d":"x"},null],"z":1}');
  });
});
