import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ALLOWED_SOURCE_ORIGIN } from "./sources.mjs";
import { DEFAULT_XLSX_LIMITS } from "./xlsx-reader.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PINNED_CA_BUNDLE_PATH = path.resolve(__dirname, "../certs/isrg-roots.pem");

export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const DEFAULT_RETRY_DELAYS_MS = [2_000, 6_000];
const MAX_REDIRECTS = 3;
const CURL_FILE_SIZE_EXCEEDED = 63;
const PORTAL_HEADERS = {
  Cookie: "AspxAutoDetectCookieSupport=1",
  "User-Agent": BROWSER_USER_AGENT,
};

/**
 * Download recusado por segurança (domínio ou tamanho): não há nova tentativa. `redirectedTo` traz o
 * destino, nunca aberto, quando a recusa foi de um redirecionamento.
 */
export class BlockedDownloadError extends Error {
  redirectedTo = null;
}

/** Compara a origem inteira (protocolo, domínio e porta), e não só o começo do endereço. */
export function isOfficialUrl(url) {
  return URL.canParse(url) && new URL(url).origin === new URL(ALLOWED_SOURCE_ORIGIN).origin;
}

export function assertOfficialUrl(url) {
  if (!isOfficialUrl(url)) {
    throw new BlockedDownloadError(
      `URL fora da origem oficial permitida (${ALLOWED_SOURCE_ORIGIN}): ${url}`,
    );
  }
}

/** Endereço do redirecionamento, aceito só dentro dos endereços oficiais permitidos. */
function resolveRedirect(location, currentUrl, assertUrl = assertOfficialUrl) {
  const target = URL.canParse(location, currentUrl) ? new URL(location, currentUrl).href : location;
  try {
    assertUrl(target);
  } catch (error) {
    if (error instanceof BlockedDownloadError) {
      error.redirectedTo = target;
    }
    throw error;
  }
  return target;
}

function assertWithinLimit(size, maxBytes) {
  if (size > maxBytes) {
    throw new BlockedDownloadError(`Arquivo baixado excede o limite de ${maxBytes} bytes.`);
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

/** Lê o corpo em partes e interrompe o download assim que ele passa do limite. */
async function readLimitedBody(response, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    assertWithinLimit(size, maxBytes);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * Uma tentativa de leitura, com o conteúdo e os cabeçalhos da resposta final. O padrão é o Portal da
 * NF-e; outro robô informa os próprios endereços permitidos em `assertUrl`, conferidos também a cada
 * redirecionamento.
 */
export async function requestWithFetch(
  sourceUrl,
  {
    fetchFn = fetch,
    maxBytes = DEFAULT_XLSX_LIMITS.maxArchiveBytes,
    timeoutMs = 45_000,
    assertUrl = assertOfficialUrl,
    headers = PORTAL_HEADERS,
  } = {},
) {
  assertUrl(sourceUrl);

  const signal = AbortSignal.timeout(timeoutMs);
  let url = sourceUrl;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await fetchFn(url, {
      headers,
      redirect: "manual",
      signal,
    });

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location !== null) {
      await response.body?.cancel();
      url = resolveRedirect(location, url, assertUrl);
      continue;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao baixar ${sourceUrl}`);
    }
    assertWithinLimit(Number(response.headers.get("content-length") ?? "0"), maxBytes);
    return { content: await readLimitedBody(response, maxBytes), headers: response.headers };
  }
  throw new Error(`Mais de ${MAX_REDIRECTS} redirecionamentos ao baixar ${sourceUrl}`);
}

export async function downloadWithFetch(sourceUrl, options) {
  return (await requestWithFetch(sourceUrl, options)).content;
}

/** Cabeçalhos gravados pelo curl; com mais de uma resposta, valem os da última. */
function readCurlHeaders(headerFile) {
  const headers = new Headers();
  if (!fs.existsSync(headerFile)) {
    return headers;
  }
  const lastResponse = fs.readFileSync(headerFile, "latin1").trim().split(/\r?\n\r?\n/).at(-1) ?? "";
  const disposition = /^content-disposition:[ \t]*([^\r\n]*)/im.exec(lastResponse);
  if (disposition !== null) {
    headers.set("content-disposition", disposition[1]);
  }
  return headers;
}

const execFileAsync = promisify(execFile);

/** Assíncrono: enquanto o curl espera um site, a leitura dos outros continua. */
async function runCurl(command, args) {
  return (await execFileAsync(command, args, { shell: false, encoding: "buffer" })).stdout;
}

/**
 * Baixa via `curl` sem shell (`execFile` com array de argumentos), usando explicitamente
 * `--cacert` apontando para os certificados raiz ISRG pinados (verificação TLS estrita). O `curl`
 * não segue redirecionamento sozinho: cada destino é conferido antes da chamada seguinte.
 */
export async function requestWithCurl(
  sourceUrl,
  {
    caBundlePath = PINNED_CA_BUNDLE_PATH,
    maxBytes = DEFAULT_XLSX_LIMITS.maxArchiveBytes,
    connectTimeoutSec = 30,
    maxTimeSec = 60,
    execFn = runCurl,
    assertUrl = assertOfficialUrl,
  } = {},
) {
  assertUrl(sourceUrl);
  if (!fs.existsSync(caBundlePath)) {
    throw new Error(`Bundle CA pinado não encontrado: ${caBundlePath}`);
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "audita-reforma-dados-"));
  const tempFile = path.join(tempDir, "workbook.xlsx");
  const headerFile = path.join(tempDir, "headers.txt");
  const requestOnce = async (url) => {
    const output = await execFn(
      "curl",
      [
        "-4",
        "-fsS",
        "--proto",
        "=https",
        "--max-filesize",
        String(maxBytes),
        "--write-out",
        "%{http_code} %{redirect_url}",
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
        "--dump-header",
        headerFile,
        "-o",
        tempFile,
        url,
      ],
    );
    const [status, location = ""] = output.toString("utf8").trim().split(" ");
    return { status: Number(status), location };
  };

  try {
    let url = sourceUrl;
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
      const { status, location } = await requestOnce(url);
      if (status === 200) {
        assertWithinLimit(fs.statSync(tempFile).size, maxBytes);
        return { content: fs.readFileSync(tempFile), headers: readCurlHeaders(headerFile) };
      }
      if (location === "") {
        throw new Error(`HTTP ${status} ao baixar ${sourceUrl}`);
      }
      url = resolveRedirect(location, url, assertUrl);
    }
    throw new Error(`Mais de ${MAX_REDIRECTS} redirecionamentos ao baixar ${sourceUrl}`);
  } catch (error) {
    if (error?.code === CURL_FILE_SIZE_EXCEEDED) {
      assertWithinLimit(Infinity, maxBytes);
    }
    throw error;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export async function downloadWithCurl(sourceUrl, options) {
  return (await requestWithCurl(sourceUrl, options)).content;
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
      if (fetchError instanceof BlockedDownloadError) {
        throw fetchError;
      }

      try {
        return await curlFn(sourceUrl, { caBundlePath, maxBytes });
      } catch (curlError) {
        if (curlError instanceof BlockedDownloadError) {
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
