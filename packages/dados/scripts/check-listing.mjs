import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { downloadOfficialFile } from "./download.mjs";
import {
  compareCatalogWithListing,
  formatExternalLinks,
  formatListingReport,
  inspectNewFiles,
  parseCurrentFiles,
  parseExternalLinks,
} from "./listing.mjs";
import { OFFICIAL_LISTING_URL, OFFICIAL_WORKBOOKS } from "./sources.mjs";

const MAX_LISTING_BYTES = 2 * 1024 * 1024;

function readOption(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) {
    return null;
  }
  const value = process.argv[index + 1];
  if (!value) {
    throw new Error(`Uso: ${name} <caminho>`);
  }
  return path.resolve(value);
}

async function readListing(fromFile) {
  const page =
    fromFile === null
      ? await downloadOfficialFile(OFFICIAL_LISTING_URL, { maxBytes: MAX_LISTING_BYTES })
      : fs.readFileSync(fromFile);
  return page.toString("utf8");
}

/**
 * Acrescenta ao texto do PR do robô os links de IBS/CBS fora do domínio oficial. Se a listagem não
 * puder ser lida, o PR sai com essa ressalva; a falha em si é tratada pelo job `check-listing`.
 */
async function appendExternalLinks(bodyFile, fromFile) {
  let lines;
  try {
    lines = formatExternalLinks(parseExternalLinks(await readListing(fromFile)));
  } catch (error) {
    console.error(error);
    lines = [
      "### Links de IBS/CBS fora do domínio oficial",
      "",
      "Não foi possível ler a listagem do Portal nesta execução para procurar links externos.",
      "",
    ];
  }
  if (lines.length > 0) {
    fs.appendFileSync(bodyFile, `\n${lines.join("\n")}`, "utf8");
  }
}

async function main() {
  const fromFile = readOption("--from-file");
  const reportFile = readOption("--report-file");
  const bodyFile = readOption("--append-external-links");
  if (bodyFile !== null) {
    await appendExternalLinks(bodyFile, fromFile);
    return;
  }

  const html = await readListing(fromFile);
  const result = compareCatalogWithListing(
    OFFICIAL_WORKBOOKS,
    parseCurrentFiles(html),
    parseExternalLinks(html),
  );

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `new_versions=${result.hasNews}\n`, "utf8");
  }
  if (!result.hasNews) {
    console.log('Listagem do Portal: todos os arquivos do catálogo continuam em "Vigentes".');
    return;
  }

  if (reportFile === null) {
    console.log(formatListingReport(result, OFFICIAL_LISTING_URL));
    return;
  }
  // Uma tentativa por arquivo: o aviso não depende do download.
  const uncatalogued = await inspectNewFiles(result.uncatalogued, (url) =>
    downloadOfficialFile(url, { maxAttempts: 1 }),
  );
  const report = formatListingReport({ ...result, uncatalogued }, OFFICIAL_LISTING_URL);
  fs.writeFileSync(reportFile, report, "utf8");
}

await main();
