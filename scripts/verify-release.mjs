import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");

export const PUBLISHABLE_PACKAGES = [
  { name: "@audita-reforma/dados", relPath: "packages/dados/package.json", internalDeps: [] },
  {
    name: "@audita-reforma/core",
    relPath: "packages/core/package.json",
    internalDeps: ["@audita-reforma/dados"],
  },
  {
    name: "@audita-reforma/cli",
    relPath: "packages/cli/package.json",
    internalDeps: ["@audita-reforma/core", "@audita-reforma/dados"],
  },
];

export const MIN_NPM_OIDC_VERSION = "11.5.1";
const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export function isValidSemver(version) {
  return typeof version === "string" && SEMVER_REGEX.test(version);
}

export function isVersionAtLeast(current, minimum) {
  const parseCore = (raw) => {
    const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(raw).trim());
    if (!match) {
      return null;
    }
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  };
  const a = parseCore(current);
  const b = parseCore(minimum);
  if (!a || !b) {
    return false;
  }
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return true;
}

export function verifyLocalPackageVersions(repoRoot, targetVersion) {
  if (!isValidSemver(targetVersion)) {
    throw new Error(
      `Versão alvo inválida "${targetVersion}". Informe uma versão SemVer exata (ex.: 0.1.1).`,
    );
  }

  for (const pkg of PUBLISHABLE_PACKAGES) {
    const pkgFile = path.join(repoRoot, pkg.relPath);
    const data = JSON.parse(fs.readFileSync(pkgFile, "utf8"));

    if (data.name !== pkg.name) {
      throw new Error(`Esperado pacote "${pkg.name}" em ${pkg.relPath}, encontrado "${data.name}".`);
    }
    if (data.version !== targetVersion) {
      throw new Error(
        `Versão divergente em ${pkg.name}: package.json tem "${data.version}", mas o alvo é "${targetVersion}".`,
      );
    }

    for (const depName of pkg.internalDeps) {
      const depVersion = data.dependencies?.[depName];
      if (depVersion !== targetVersion) {
        throw new Error(
          `Dependência interna divergente em ${pkg.name}: "${depName}" está em "${depVersion ?? "ausente"}", esperado "${targetVersion}".`,
        );
      }
    }
  }
}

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
  throw new Error("Não foi possível localizar npm-cli.js para verificar a versão do npm.");
}

export function getInstalledNpmVersion() {
  const npmCliJs = resolveNpmCliJs();
  return execFileSync(process.execPath, [npmCliJs, "--version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

export async function verifyVersionAbsentOnRegistry(
  pkgName,
  targetVersion,
  fetchImpl = fetch,
  registryBaseUrl = "https://registry.npmjs.org",
) {
  const url = `${registryBaseUrl.replace(/\/$/, "")}/${pkgName}`;
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/vnd.npm.install-v1+json",
    },
    signal: AbortSignal.timeout(15_000),
  });

  if (response.status === 404) {
    return { exists: false };
  }
  if (!response.ok) {
    throw new Error(
      `Falha ao consultar ${pkgName} no registro npm (HTTP ${response.status}). Abortando por segurança.`,
    );
  }

  const body = await response.json();
  const versions = body && typeof body === "object" ? body.versions : null;
  if (versions && Object.prototype.hasOwnProperty.call(versions, targetVersion)) {
    throw new Error(
      `Versão ${targetVersion} do pacote ${pkgName} já existe no npm. Abortando publicação.`,
    );
  }

  return { exists: false };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const targetVersion = (process.env.TARGET_VERSION ?? "").trim();

  if (args.has("--check-npm-cli")) {
    const npmVersion = getInstalledNpmVersion();
    if (!isVersionAtLeast(npmVersion, MIN_NPM_OIDC_VERSION)) {
      throw new Error(
        `npm ${npmVersion} detectado, mas Trusted Publishing (OIDC) exige npm >= ${MIN_NPM_OIDC_VERSION}.`,
      );
    }
    console.log(`npm CLI OK: v${npmVersion} (>= ${MIN_NPM_OIDC_VERSION})`);
  }

  verifyLocalPackageVersions(DEFAULT_REPO_ROOT, targetVersion);
  console.log(`Versões locais e dependências internas conferidas: ${targetVersion}`);

  if (args.has("--check-registry")) {
    for (const pkg of PUBLISHABLE_PACKAGES) {
      await verifyVersionAbsentOnRegistry(pkg.name, targetVersion);
      console.log(`Registro npm OK: ${pkg.name}@${targetVersion} ainda não publicada.`);
    }
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  main().catch((err) => {
    console.error(`Erro na verificação de release: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
}
