import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ALLOWED_SOURCE_ORIGIN } from "./sources.mjs";
import { DEFAULT_XLSX_LIMITS } from "./xlsx-reader.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PINNED_CA_BUNDLE_PATH = path.resolve(__dirname, "../certs/isrg-roots.pem");

export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const DEFAULT_RETRY_DELAYS_MS = [2_000, 6_000];

export function assertOfficialUrl(url) {
  if (!url.startsWith(ALLOWED_SOURCE_ORIGIN)) {
    throw new Error(`URL fora da origem oficial permitida (${ALLOWED_SOURCE_ORIGIN}): ${url}`);
  }
}

function defaultSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function formatError(error) {
  if (!error) {
    return "erro desconhecido";
  }
  const causeCode = error?.cause?.code ? ` (${error.cause.code})` : "";
  const message = error instanceof Error ? error.message : String(error);
  return `${message}${causeCode}`;
}

export async function downloadWithFetch(
  sourceUrl,
  {
    fetchFn = fetch,
    maxBytes = DEFAULT_XLSX_LIMITS.maxArchiveBytes,
    timeoutMs = 45_000,
  } = {},
) {
  assertOfficialUrl(sourceUrl);

  const response = await fetchFn(sourceUrl, {
    headers: {
      Cookie: "AspxAutoDetectCookieSupport=1",
      "User-Agent": BROWSER_USER_AGENT,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ao baixar ${sourceUrl}`);
  }

  const declaredLength = Number(response.headers?.get?.("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error(`Resposta excede o limite de ${maxBytes} bytes (${declaredLength} bytes).`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (buffer.length > maxBytes) {
    throw new Error(`Arquivo baixado excede o limite de ${maxBytes} bytes (${buffer.length} bytes).`);
  }
  return buffer;
}

/**
 * Baixa via `curl` sem shell (`execFileSync` com array de argumentos), usando explicitamente
 * `--cacert` apontando para os certificados raiz ISRG pinados (verificação TLS estrita).
 */
export function downloadWithCurl(
  sourceUrl,
  {
    caBundlePath = PINNED_CA_BUNDLE_PATH,
    maxBytes = DEFAULT_XLSX_LIMITS.maxArchiveBytes,
    connectTimeoutSec = 30,
    maxTimeSec = 60,
  } = {},
) {
  assertOfficialUrl(sourceUrl);
  if (!fs.existsSync(caBundlePath)) {
    throw new Error(`Bundle CA pinado não encontrado: ${caBundlePath}`);
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "audita-reforma-dados-"));
  const tempFile = path.join(tempDir, "workbook.xlsx");
  try {
    execFileSync(
      "curl",
      [
        "-4",
        "-fsSL",
        "--http1.1",
        "--connect-timeout",
        String(connectTimeoutSec),
        "--max-time",
        String(maxTimeSec),
        "--cacert",
        caBundlePath,
        "-H",
        `User-Agent: ${BROWSER_USER_AGENT}`,
        "-H",
        "Cookie: AspxAutoDetectCookieSupport=1",
        "-o",
        tempFile,
        sourceUrl,
      ],
      { shell: false, stdio: "pipe" },
    );

    const stat = fs.statSync(tempFile);
    if (stat.size > maxBytes) {
      throw new Error(`Arquivo baixado via curl excede o limite de ${maxBytes} bytes (${stat.size} bytes).`);
    }
    return fs.readFileSync(tempFile);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * Baixa uma planilha oficial do Portal Nacional da NF-e com verificação TLS estrita,
 * retry com backoff exponencial (3 tentativas) e fallback real para `curl --cacert`
 * quando `fetch` falhar por TLS, timeout ou erro de conexão.
 */
export async function downloadOfficialFile(
  sourceUrl,
  {
    fetchFn = fetch,
    curlFn = downloadWithCurl,
    sleepFn = defaultSleep,
    maxAttempts = 3,
    retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
    maxBytes = DEFAULT_XLSX_LIMITS.maxArchiveBytes,
    caBundlePath = PINNED_CA_BUNDLE_PATH,
    timeoutMs = 45_000,
  } = {},
) {
  assertOfficialUrl(sourceUrl);

  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await downloadWithFetch(sourceUrl, { fetchFn, maxBytes, timeoutMs });
    } catch (fetchError) {
      if (fetchError instanceof Error && fetchError.message.includes("excede o limite")) {
        throw fetchError;
      }

      try {
        return await curlFn(sourceUrl, { caBundlePath, maxBytes });
      } catch (curlError) {
        if (curlError instanceof Error && curlError.message.includes("excede o limite")) {
          throw curlError;
        }
        lastError = new Error(
          `Tentativa ${attempt}/${maxAttempts} falhou para ${sourceUrl} — fetch: ${formatError(fetchError)}; curl: ${formatError(curlError)}`,
        );
      }
    }

    if (attempt < maxAttempts) {
      const delayMs = retryDelaysMs[attempt - 1] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 2_000;
      await sleepFn(delayMs);
    }
  }

  throw lastError ?? new Error(`Falha ao baixar ${sourceUrl}`);
}
