import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

function parseCspDirectives(cspString) {
  const map = new Map();
  for (const part of cspString.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    const [directive, ...rest] = trimmed.split(/\s+/);
    map.set(directive.toLowerCase(), rest.join(" "));
  }
  return map;
}

function getHeadersForSource(hosting, source) {
  const block = (hosting.headers ?? []).find((entry) => entry.source === source);
  expect(block, `Bloco de headers ausente para source "${source}"`).toBeDefined();
  const map = new Map();
  for (const header of block.headers ?? []) {
    map.set(header.key, header.value);
  }
  return map;
}

describe("configuração do Firebase Hosting (firebase.json e .firebaserc)", () => {
  const firebaseConfig = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "firebase.json"), "utf8"),
  );
  const hosting = firebaseConfig.hosting;

  it("configura public em apps/web/dist, cleanUrls, trailingSlash false e sem rewrite de SPA", () => {
    expect(hosting).toBeDefined();
    expect(hosting.public).toBe("apps/web/dist");
    expect(hosting.cleanUrls).toBe(true);
    expect(hosting.trailingSlash).toBe(false);
    expect(hosting.rewrites).toBeUndefined();
  });

  it("define cabeçalhos de segurança obrigatórios em /** e CSP consistente com a meta tag de index.html", () => {
    const headers = getHeadersForSource(hosting, "/**");

    const headerCsp = headers.get("Content-Security-Policy");
    expect(headerCsp).toBeDefined();
    expect(headerCsp).toContain("frame-ancestors 'none'");
    expect(headerCsp).toContain("connect-src 'none'");

    const indexHtml = fs.readFileSync(path.join(REPO_ROOT, "apps/web/index.html"), "utf8");
    const metaMatch = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(indexHtml);
    expect(metaMatch, "Meta tag CSP não encontrada em apps/web/index.html").not.toBeNull();

    const metaDirectives = parseCspDirectives(metaMatch[1]);
    const headerDirectives = parseCspDirectives(headerCsp);

    // Todas as diretivas da meta tag devem existir com o mesmo valor exato no cabeçalho HTTP
    for (const [directive, value] of metaDirectives.entries()) {
      expect(
        headerDirectives.get(directive),
        `Diretiva CSP "${directive}" diverge entre apps/web/index.html e firebase.json`,
      ).toBe(value);
    }

    // Única diretiva adicional no cabeçalho HTTP é frame-ancestors 'none' (inválida em <meta>)
    const extraInHeader = [...headerDirectives.keys()].filter((d) => !metaDirectives.has(d));
    expect(extraInHeader).toEqual(["frame-ancestors"]);
    expect(headerDirectives.get("frame-ancestors")).toBe("'none'");

    // Demais cabeçalhos de segurança
    const hsts = headers.get("Strict-Transport-Security");
    expect(hsts).toBe("max-age=31536000; includeSubDomains");
    expect(hsts).not.toContain("preload");

    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");

    const permissionsPolicy = headers.get("Permissions-Policy");
    expect(permissionsPolicy).toBeDefined();
    for (const feature of ["camera=()", "microphone=()", "geolocation=()", "payment=()"]) {
      expect(permissionsPolicy).toContain(feature);
    }
  });

  it("configura Cache-Control correto para index.html, /assets/** e /favicon.svg", () => {
    expect(getHeadersForSource(hosting, "/").get("Cache-Control")).toBe("no-cache");
    expect(getHeadersForSource(hosting, "/index.html").get("Cache-Control")).toBe("no-cache");
    expect(getHeadersForSource(hosting, "/assets/**").get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(getHeadersForSource(hosting, "/favicon.svg").get("Cache-Control")).toBe(
      "public, max-age=86400",
    );
  });

  it("mantém .firebaserc com placeholder e firebase-tools fora das dependências do repositório", () => {
    const firebaserc = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, ".firebaserc"), "utf8"),
    );
    expect(typeof firebaserc.projects?.default).toBe("string");
    expect(firebaserc.projects.default.length).toBeGreaterThan(0);

    for (const relPkg of ["package.json", "apps/web/package.json"]) {
      const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, relPkg), "utf8"));
      expect(pkg.dependencies?.["firebase-tools"]).toBeUndefined();
      expect(pkg.devDependencies?.["firebase-tools"]).toBeUndefined();
    }
  });
});
