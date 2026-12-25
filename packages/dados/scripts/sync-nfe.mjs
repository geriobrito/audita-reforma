import fs from "node:fs";
import { KNOWN_PATH, formatKnown } from "./nfe/known.mjs";
import { takeSnapshot } from "./nfe/read.mjs";
import { allowSlowConnections } from "./robot/network.mjs";
import { toBrasiliaDate } from "./robot/text.mjs";

allowSlowConnections();

/** Grava o que existe hoje nas páginas oficiais da NF-e, para revisão no diff. */
const snapshot = await takeSnapshot();
fs.writeFileSync(KNOWN_PATH, formatKnown({ checkedAt: toBrasiliaDate(Date.now()), ...snapshot }), "utf8");
const fileCount = Object.values(snapshot.pages).flat().length;
console.log(
  `Lista gravada: ${fileCount} arquivos e ${snapshot.notices.length} avisos. Revise o diff antes do commit.`,
);
