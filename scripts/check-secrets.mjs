import { execFileSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const ALLOWED_PUBLIC_CA_FILES = new Set(["packages/dados/certs/isrg-roots.pem"]);

const FORBIDDEN_FILE_PATTERNS = [
  {
    id: "env-file",
    label: "arquivo .env",
    test: (filePath) =>
      /(^|\/)\.env(\..+)?$/i.test(filePath) && !/(^|\/)\.env\.example$/i.test(filePath),
  },
  {
    id: "sensitive-extension",
    label: "arquivo de chave ou certificado",
    test: (filePath) =>
      /\.(pem|key|pfx|p12|kdbx|agekey)$/i.test(filePath) &&
      !ALLOWED_PUBLIC_CA_FILES.has(filePath),
  },
];

const PLACEHOLDER_PATTERNS = [
  /^(\$\{|<|\[|\{\{)/,
  /^(example|placeholder|changeme|replace[_-]?me|your[_-]|seu[_-]|sua[_-]|dummy|fake)/i,
  /(example|placeholder|changeme|your[_-]|seu[_-]|sua[_-])/i,
  /^(x+|[*]+|_+|\.+)$/i,
];

function isPlaceholder(value) {
  const trimmed = value.trim();
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

const LINE_RULES = [
  {
    id: "private-key",
    label: "chave privada",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  },
  {
    id: "github-token",
    label: "token do GitHub",
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  },
  {
    id: "aws-access-key",
    label: "chave de acesso AWS",
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    id: "google-api-key",
    label: "chave de API Google",
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/,
  },
  {
    id: "slack-token",
    label: "token Slack",
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    id: "npm-token",
    label: "token npm",
    regex: /\bnpm_[A-Za-z0-9]{36}\b/,
  },
  {
    id: "stripe-secret-key",
    label: "chave secreta Stripe",
    regex: /\bsk_(?:live|test)_[0-9A-Za-z]{24,}\b/,
  },
  {
    id: "hardcoded-secret",
    label: "senha ou segredo hardcoded",
    regex:
      /["']?\b(?:password|passwd|senha|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret)\b["']?\s*[:=]\s*["']([^"'\s]{6,})["']/i,
    validateMatch: (match) => !isPlaceholder(match[1] ?? ""),
  },
  {
    id: "env-hardcoded-secret",
    label: "senha ou segredo hardcoded em variável de ambiente",
    regex:
      /^\s*(?:export\s+)?[A-Z0-9_]*(?:PASSWORD|PASSWD|SENHA|SECRET|API_KEY|ACCESS_TOKEN|AUTH_TOKEN|PRIVATE_KEY)\s*=\s*([^\s#"'`]{6,})/,
    validateMatch: (match) => !isPlaceholder(match[1] ?? ""),
  },
];

export function scanStagedDiff(diffText, stagedFiles = []) {
  const findings = [];

  for (const rawFile of stagedFiles) {
    const filePath = rawFile.replace(/\\/g, "/");
    for (const rule of FORBIDDEN_FILE_PATTERNS) {
      if (rule.test(filePath)) {
        findings.push({
          file: filePath,
          line: null,
          ruleId: rule.id,
          label: rule.label,
        });
      }
    }
  }

  let currentFile = "<staged>";
  let currentLine = 0;

  for (const rawLine of diffText.split(/\r?\n/)) {
    if (rawLine.startsWith("+++ b/")) {
      currentFile = rawLine.slice(6);
      continue;
    }

    if (rawLine.startsWith("@@ ")) {
      const hunkMatch = /\+(\d+)/.exec(rawLine);
      currentLine = hunkMatch ? Number.parseInt(hunkMatch[1], 10) : 0;
      continue;
    }

    if (!rawLine.startsWith("+") || rawLine.startsWith("+++")) {
      continue;
    }

    const content = rawLine.slice(1);
    for (const rule of LINE_RULES) {
      const match = rule.regex.exec(content);
      if (match && (!rule.validateMatch || rule.validateMatch(match))) {
        findings.push({
          file: currentFile,
          line: currentLine || null,
          ruleId: rule.id,
          label: rule.label,
        });
      }
    }

    currentLine += 1;
  }

  return findings;
}

function runCli() {
  const stagedFilesOutput = execFileSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR"],
    { encoding: "utf8" },
  );
  const stagedFiles = stagedFilesOutput
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  const diffText = execFileSync(
    "git",
    ["diff", "--cached", "--unified=0", "--no-color", "--diff-filter=ACMR"],
    { encoding: "utf8" },
  );

  const findings = scanStagedDiff(diffText, stagedFiles);
  if (findings.length === 0) {
    return 0;
  }

  console.error("Bloqueado pelo hook de segurança: possível segredo detectado no stage:\n");
  for (const finding of findings) {
    const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;
    console.error(`  - [${finding.ruleId}] ${finding.label} em ${location}`);
  }
  console.error(
    "\nRemova o segredo ou substitua por placeholder/variável de ambiente antes de commitar.",
  );
  return 1;
}

const isDirectRun =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  process.exitCode = runCli();
}
