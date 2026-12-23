import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { downloadOfficialFile } from "./download.mjs";
import { compareCatalogWithListing, formatListingReport, parseCurrentFiles } from "./listing.mjs";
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

async function main() {
  const fromFile = readOption("--from-file");
  const reportFile = readOption("--report-file");
  const page =
    fromFile === null
      ? await downloadOfficialFile(OFFICIAL_LISTING_URL, { maxBytes: MAX_LISTING_BYTES })
      : fs.readFileSync(fromFile);

  const result = compareCatalogWithListing(
    OFFICIAL_WORKBOOKS,
    parseCurrentFiles(page.toString("utf8")),
  );

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `new_versions=${result.hasNews}\n`, "utf8");
  }
  if (!result.hasNews) {
    console.log('Listagem do Portal: todos os arquivos do catálogo continuam em "Vigentes".');
    return;
  }

  const report = formatListingReport(result, OFFICIAL_LISTING_URL);
  if (reportFile === null) {
    console.log(report);
  } else {
    fs.writeFileSync(reportFile, report, "utf8");
  }
}

await main();
