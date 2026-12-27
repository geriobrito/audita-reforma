import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

describe("@audita-reforma/web — segurança de CSP, renderização e privacidade offline", () => {
  it("declara CSP rígida, favicon local e metadados em index.html sem recursos externos carregáveis", () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");

    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("default-src 'self'");
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("style-src 'self'");
    expect(html).toContain("img-src 'self'");
    expect(html).toContain("font-src 'self'");
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("object-src 'none'");
    expect(html).toContain("base-uri 'self'");
    expect(html).toContain("form-action 'none'");
    expect(html).not.toContain("'unsafe-inline'");
    expect(html).not.toContain("'unsafe-eval'");
    expect(html).not.toContain("data:");

    // Favicon local SVG e canonical declarativo
    expect(html).toContain('rel="icon" type="image/svg+xml" href="/favicon.svg"');
    expect(fs.existsSync(path.join(WEB_ROOT, "public/favicon.svg"))).toBe(true);
    expect(html).toContain('rel="canonical" href="https://auditareforma.com.br/"');
    expect(html).toContain('property="og:url" content="https://auditareforma.com.br/"');

    // Nenhuma URL externa em atributos carregáveis (src, stylesheet, preload, icon, etc.)
    expect(html).not.toMatch(/\bsrc=["']https?:\/\//i);
    expect(html).not.toMatch(/rel=["'](?:stylesheet|preload|modulepreload|icon)[^"']*["'][^>]*href=["']https?:\/\//i);
    expect(html).not.toMatch(/href=["']https?:\/\/(?!auditareforma\.com\.br\/["'])/i);
    // Em content, só o endereço do site e a imagem de prévia, que a página não carrega
    expect(html).not.toMatch(/content=["']https?:\/\/(?!auditareforma\.com\.br\/(?:og\.png)?["'])/i);
  });

  it("proíbe innerHTML, dangerouslySetInnerHTML, eval, inline style e chamadas de rede em apps/web/src", () => {
    const files = collectSourceFiles(path.join(WEB_ROOT, "src"));
    expect(files.length).toBeGreaterThan(0);

    const forbiddenPatterns: readonly { readonly name: string; readonly regex: RegExp }[] = [
      { name: "innerHTML", regex: /\binnerHTML\b/ },
      { name: "dangerouslySetInnerHTML", regex: /\bdangerouslySetInnerHTML\b/ },
      { name: "eval(", regex: /\beval\s*\(/ },
      { name: "new Function", regex: /\bnew\s+Function\b/ },
      { name: "fetch(", regex: /\bfetch\s*\(/ },
      { name: "XMLHttpRequest", regex: /\bXMLHttpRequest\b/ },
      { name: "sendBeacon", regex: /\bsendBeacon\b/ },
      { name: "WebSocket ou EventSource", regex: /new\s+(?:WebSocket|EventSource)\b/ },
      { name: "gravação no navegador", regex: /\b(?:localStorage|sessionStorage|indexedDB|cookieStore)\b|document\.cookie/ },
      { name: "dado no endereço", regex: /\b(?:pushState|replaceState|URLSearchParams)\b|location(?:\.\w+)?\s*=[^=]/ },
      { name: "formulário, que poderia enviar campos", regex: /<form\b/ },
      { name: "registro no console, que extensões do navegador podem ler", regex: /\bconsole\s*\./ },
      { name: "inline JSX style", regex: /\bstyle=\{\{/ },
    ];

    // As telas que recebem dado digitado ou respostas do usuário não podem sair da varredura.
    const names = files.map((file) => path.basename(file));
    for (const name of [
      "App.tsx",
      "CalculatorPage.tsx",
      "ConfirmationList.tsx",
      "ContextPanel.tsx",
      "ContextQuestionForm.tsx",
      "context-batch.ts",
      "context-questions.ts",
    ]) {
      expect(names).toContain(name);
    }

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf8");
      for (const pattern of forbiddenPatterns) {
        expect(
          pattern.regex.test(content),
          `Encontrado padrão proibido (${pattern.name}) em ${path.relative(WEB_ROOT, filePath)}`,
        ).toBe(false);
      }
    }
  });
});
