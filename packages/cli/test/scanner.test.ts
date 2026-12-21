import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CliInputError,
  SafeFileReadError,
  isPathInsideRoot,
  readXmlFileSafely,
  scanInputPaths,
} from "../src/scanner.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("@audita-reforma/cli — scanner recursivo seguro", () => {
  it("varre recursivamente .xml em ordem determinística, ignora outros tipos e recusa .zip", () => {
    const root = createTempDir("audita-scan-");
    fs.mkdirSync(path.join(root, "sub"));
    fs.writeFileSync(path.join(root, "b.xml"), "<NFe/>", "utf8");
    fs.writeFileSync(path.join(root, "a.xml"), "<NFe/>", "utf8");
    fs.writeFileSync(path.join(root, "notas.zip"), "PK\x03\x04", "utf8");
    fs.writeFileSync(path.join(root, "leia-me.txt"), "ignorar", "utf8");
    fs.writeFileSync(path.join(root, "sub", "c.xml"), "<NFe/>", "utf8");

    const entries = scanInputPaths([root], undefined, root);
    expect(entries.map((e) => e.displayPath)).toEqual(["a.xml", "b.xml", "notas.zip", "sub/c.xml"]);
    expect(entries[0]?.kind).toBe("xml");
    expect(entries[2]).toMatchObject({
      kind: "error",
      code: "ZIP_NOT_SUPPORTED",
    });
  });

  it("impõe limite por arquivo, teto de quantidade de arquivos e volume total do lote", () => {
    const root = createTempDir("audita-limits-");
    fs.writeFileSync(path.join(root, "ok.xml"), "<NFe/>", "utf8");
    fs.writeFileSync(path.join(root, "grande.xml"), `<NFe>${"x".repeat(200)}</NFe>`, "utf8");

    // Arquivo acima de maxFileBytes vira erro individual sem derrubar o lote
    const byFile = scanInputPaths([root], { maxFileBytes: 100, maxFiles: 10, maxTotalBytes: 10_000 }, root);
    expect(byFile).toHaveLength(2);
    expect(byFile.find((e) => e.displayPath === "grande.xml")).toMatchObject({
      kind: "error",
      code: "FILE_TOO_LARGE",
    });
    expect(byFile.find((e) => e.displayPath === "ok.xml")?.kind).toBe("xml");

    // Acima do teto de arquivos dispara CliInputError (código de saída 2)
    try {
      scanInputPaths([root], { maxFileBytes: 10_000, maxFiles: 1, maxTotalBytes: 10_000 }, root);
      expect.unreachable("deveria falhar por BATCH_FILE_LIMIT_EXCEEDED");
    } catch (err) {
      expect(err).toBeInstanceOf(CliInputError);
      expect((err as CliInputError).code).toBe("BATCH_FILE_LIMIT_EXCEEDED");
    }

    // Acima do volume total dispara CliInputError (código de saída 2)
    try {
      scanInputPaths([root], { maxFileBytes: 10_000, maxFiles: 10, maxTotalBytes: 50 }, root);
      expect.unreachable("deveria falhar por BATCH_SIZE_LIMIT_EXCEEDED");
    } catch (err) {
      expect(err).toBeInstanceOf(CliInputError);
      expect((err as CliInputError).code).toBe("BATCH_SIZE_LIMIT_EXCEEDED");
    }
  });

  it("bloqueia contenção de caminhos e não segue symlink/junção apontando para fora da pasta informada", () => {
    const base = createTempDir("audita-symlink-");
    const insideDir = path.join(base, "lote");
    const outsideDir = path.join(base, "fora");
    fs.mkdirSync(insideDir);
    fs.mkdirSync(outsideDir);
    fs.writeFileSync(path.join(insideDir, "interna.xml"), "<NFe/>", "utf8");
    fs.writeFileSync(path.join(outsideDir, "segredo.xml"), "<NFe/>", "utf8");

    expect(isPathInsideRoot(insideDir, path.join(insideDir, "interna.xml"))).toBe(true);
    expect(isPathInsideRoot(insideDir, insideDir)).toBe(true);
    expect(isPathInsideRoot(insideDir, path.join(outsideDir, "segredo.xml"))).toBe(false);
    // Prefixo parecido (lote vs lote-extra) nunca pode ser confundido com subdiretório
    expect(isPathInsideRoot(insideDir, `${insideDir}-extra`)).toBe(false);

    // Em POSIX/CI Linux, symlinks de diretório e de arquivo são criados normalmente;
    // em ambientes Windows restritos (sem permissão de reparse point), tratamos EPERM sem falso negativo.
    let dirLinkCreated = false;
    const linkDir = path.join(insideDir, "link-externo");
    try {
      fs.symlinkSync(outsideDir, linkDir, process.platform === "win32" ? "junction" : "dir");
      dirLinkCreated = true;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "EPERM" && code !== "EACCES") {
        throw err;
      }
    }

    let fileSymlinkCreated = false;
    const linkFile = path.join(insideDir, "atalho.xml");
    try {
      fs.symlinkSync(path.join(outsideDir, "segredo.xml"), linkFile, "file");
      fileSymlinkCreated = true;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "EPERM" && code !== "EACCES") {
        throw err;
      }
    }

    const entries = scanInputPaths([insideDir], undefined, insideDir);
    expect(entries.some((e) => e.displayPath.includes("segredo.xml"))).toBe(false);
    expect(entries.some((e) => e.displayPath === "interna.xml" && e.kind === "xml")).toBe(true);
    if (dirLinkCreated) {
      expect(entries.some((e) => e.displayPath.includes("link-externo"))).toBe(false);
    }
    if (fileSymlinkCreated) {
      expect(entries.find((e) => e.displayPath === "atalho.xml")).toMatchObject({
        kind: "error",
        code: "SYMLINK_OUTSIDE_ROOT",
      });
    }
  });

  it("lança CliInputError para caminho inexistente e SafeFileReadError ao ler arquivo acima do limite", () => {
    expect(() => scanInputPaths(["caminho-que-nao-existe-xyz"])).toThrow(CliInputError);

    const dir = createTempDir("audita-read-");
    const file = path.join(dir, "nota.xml");
    fs.writeFileSync(file, `<NFe>${"a".repeat(300)}</NFe>`, "utf8");

    expect(() => readXmlFileSafely(file, 100)).toThrow(SafeFileReadError);
    expect(readXmlFileSafely(file, 500)).toContain("<NFe>");
  });
});
