import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const PUBLISHABLE_PACKAGES = [
  {
    name: "@audita-reforma/dados",
    dir: path.join(REPO_ROOT, "packages/dados"),
    requiredFiles: ["package.json", "README.md", "LICENSE", "dist/index.js", "dist/index.d.ts"],
  },
  {
    name: "@audita-reforma/core",
    dir: path.join(REPO_ROOT, "packages/core"),
    requiredFiles: ["package.json", "README.md", "LICENSE", "dist/index.js", "dist/index.d.ts"],
  },
  {
    name: "@audita-reforma/cli",
    dir: path.join(REPO_ROOT, "packages/cli"),
    requiredFiles: [
      "package.json",
      "README.md",
      "LICENSE",
      "dist/index.js",
      "dist/cli.js",
      "dist/cli.d.ts",
    ],
  },
];

const ALLOWED_ROOT_FILES = new Set(["package.json", "README.md", "LICENSE"]);

const FORBIDDEN_PATTERNS = [
  /\.xml$/i,
  /\.zip$/i,
  /\.xlsx$/i,
  /\.env(\.|$)/i,
  /\.(pem|key|pfx|p12|crt|cer|kdbx)$/i,
  /(^|\/)(fixtures|test|tests|scripts|src|dados-clientes|privado|local|backups)\//i,
];

function resolveNpmCliJs() {
  const fromEnv = process.env.npm_execpath;
  if (fromEnv && fromEnv.endsWith(".js") && fs.existsSync(fromEnv)) {
    return fromEnv;
  }
  const nodeDir = path.dirname(process.execPath);
  const candidates = [
    path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"),
    path.resolve(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error("Não foi possível localizar npm-cli.js para executar npm pack --dry-run.");
}

function getPackFileList(pkgDir) {
  const npmCliJs = resolveNpmCliJs();
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "audita-npm-cache-"));
  try {
    const stdout = execFileSync(
      process.execPath,
      [npmCliJs, "pack", "--dry-run", "--json", "--cache", cacheDir],
      {
        cwd: pkgDir,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const parsed = JSON.parse(stdout);
    if (!Array.isArray(parsed) || parsed.length === 0 || !Array.isArray(parsed[0].files)) {
      throw new Error(`Saída inesperada do npm pack --dry-run --json em ${pkgDir}`);
    }
    return parsed[0].files.map((entry) => entry.path);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
}

describe("integridade dos tarballs publicáveis (npm pack --dry-run)", () => {
  for (const pkg of PUBLISHABLE_PACKAGES) {
    it(`${pkg.name} empacota somente dist/, README.md, LICENSE e package.json (sem arquivos proibidos)`, () => {
      const files = getPackFileList(pkg.dir);
      expect(files.length).toBeGreaterThan(0);

      for (const required of pkg.requiredFiles) {
        expect(
          files,
          `Arquivo obrigatório ausente no tarball de ${pkg.name}: ${required}`,
        ).toContain(required);
      }

      for (const filePath of files) {
        const isAllowed = ALLOWED_ROOT_FILES.has(filePath) || filePath.startsWith("dist/");
        expect(
          isAllowed,
          `Arquivo fora do escopo permitido no tarball de ${pkg.name}: ${filePath}`,
        ).toBe(true);

        for (const forbidden of FORBIDDEN_PATTERNS) {
          expect(
            forbidden.test(filePath),
            `Arquivo proibido encontrado no tarball de ${pkg.name}: ${filePath}`,
          ).toBe(false);
        }
      }
    });
  }

  it("@audita-reforma/cli preserva o shebang #!/usr/bin/env node no binário compilado dist/index.js", () => {
    const binPath = path.join(REPO_ROOT, "packages/cli/dist/index.js");
    const firstLine = fs.readFileSync(binPath, "utf8").split(/\r?\n/, 1)[0];
    expect(firstLine).toBe("#!/usr/bin/env node");
  });
});
