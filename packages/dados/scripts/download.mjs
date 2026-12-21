import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ALLOWED_SOURCE_ORIGIN } from "./sources.mjs";

export function assertOfficialUrl(url) {
  if (!url.startsWith(ALLOWED_SOURCE_ORIGIN)) {
    throw new Error(`URL fora da origem oficial permitida (${ALLOWED_SOURCE_ORIGIN}): ${url}`);
  }
}

/**
 * Baixa uma planilha oficial do Portal Nacional da NF-e com verificação TLS estrita.
 * Caso o bundle CA embutido do Node.js não reconheça a cadeia (ex.: ISRG Root YR em Node 20),
 * utiliza fallback seguro para `curl` sem shell (`execFileSync` com array de argumentos),
 * mantendo verificação TLS estrita via trust store do sistema operacional.
 */
export async function downloadOfficialFile(sourceUrl) {
  assertOfficialUrl(sourceUrl);

  try {
    const response = await fetch(sourceUrl, {
      headers: {
        Cookie: "AspxAutoDetectCookieSupport=1",
        "User-Agent": "audita-reforma-importer/0.1",
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao baixar ${sourceUrl}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (fetchError) {
    const causeCode = fetchError?.cause?.code;
    if (
      causeCode !== "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" &&
      causeCode !== "SELF_SIGNED_CERT_IN_CHAIN"
    ) {
      throw fetchError;
    }

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "audita-reforma-dados-"));
    const tempFile = path.join(tempDir, "workbook.xlsx");
    try {
      execFileSync(
        "curl",
        [
          "-fsSL",
          "--max-time",
          "30",
          "-H",
          "Cookie: AspxAutoDetectCookieSupport=1",
          "-o",
          tempFile,
          sourceUrl,
        ],
        { shell: false, stdio: "pipe" },
      );
      return fs.readFileSync(tempFile);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}
