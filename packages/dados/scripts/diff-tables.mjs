import { canonicalStringify } from "./parsers.mjs";

/** Tabelas comparadas pelo robô, na ordem em que aparecem no PR. */
export const REPORTED_TABLES = ["cst", "cClassTrib", "cCredPres", "pCBS", "pRedutor"];

/** Chave do registro: o código ou, nas tabelas da CBS por ano, o ano. */
function recordKey(record) {
  return record.code ?? String(record.year);
}

function formatScalar(value, maxLength = 72) {
  if (value === null) {
    return "null";
  }
  if (typeof value === "string") {
    const oneLine = value.replace(/\s+/g, " ").trim();
    const truncated =
      oneLine.length > maxLength ? `${oneLine.slice(0, maxLength - 1)}…` : oneLine;
    return JSON.stringify(truncated);
  }
  return String(value);
}

function recordLabel(record) {
  const raw = record.name ?? record.description ?? record.rateText ?? record.reductionText ?? "";
  const oneLine = String(raw).replace(/\s+/g, " ").trim();
  return oneLine.length > 90 ? `${oneLine.slice(0, 89)}…` : oneLine;
}

function collectFieldChanges(beforeVal, afterVal, prefix = "") {
  if (canonicalStringify(beforeVal) === canonicalStringify(afterVal)) {
    return [];
  }

  const bothPlainObjects =
    beforeVal !== null &&
    afterVal !== null &&
    typeof beforeVal === "object" &&
    typeof afterVal === "object" &&
    !Array.isArray(beforeVal) &&
    !Array.isArray(afterVal);

  if (!bothPlainObjects) {
    return [
      {
        path: prefix || "(raiz)",
        before: beforeVal,
        after: afterVal,
      },
    ];
  }

  const keys = [...new Set([...Object.keys(beforeVal), ...Object.keys(afterVal)])].sort();
  const changes = [];
  for (const key of keys) {
    const nextPath = prefix ? `${prefix}.${key}` : key;
    changes.push(...collectFieldChanges(beforeVal[key], afterVal[key], nextPath));
  }
  return changes;
}

/**
 * Compara listas de registros (antes vs. depois) indexadas pelo código ou pelo ano.
 */
export function diffTableRecords(beforeRecords, afterRecords) {
  const beforeMap = new Map(beforeRecords.map((item) => [recordKey(item), item]));
  const afterMap = new Map(afterRecords.map((item) => [recordKey(item), item]));

  const added = [];
  const removed = [];
  const changed = [];

  for (const [code, afterItem] of afterMap.entries()) {
    const beforeItem = beforeMap.get(code);
    if (!beforeItem) {
      added.push({ code, label: recordLabel(afterItem) });
    } else {
      const fields = collectFieldChanges(beforeItem, afterItem);
      if (fields.length > 0) {
        changed.push({ code, label: recordLabel(afterItem), fields });
      }
    }
  }

  for (const [code, beforeItem] of beforeMap.entries()) {
    if (!afterMap.has(code)) {
      removed.push({ code, label: recordLabel(beforeItem) });
    }
  }

  added.sort((a, b) => a.code.localeCompare(b.code));
  removed.sort((a, b) => a.code.localeCompare(b.code));
  changed.sort((a, b) => a.code.localeCompare(b.code));

  return {
    added,
    removed,
    changed,
    hasChanges: added.length > 0 || removed.length > 0 || changed.length > 0,
  };
}

function renderListWithCap(items, formatItem, cap) {
  const lines = items.slice(0, cap).map(formatItem);
  if (items.length > cap) {
    lines.push(`- … e mais ${items.length - cap} código(s).`);
  }
  return lines;
}

function shortHash(hash) {
  return hash ? `\`${hash.slice(0, 12)}…\` (\`${hash}\`)` : "—";
}

/**
 * Gera corpo legível em Markdown para o PR automático de atualização das tabelas oficiais.
 */
export function formatUpdatePrBody({
  beforeManifest,
  afterManifest,
  tableDiffs,
  maxItemsPerSection = 30,
}) {
  const beforeByTable = new Map(beforeManifest.entries.map((entry) => [entry.table, entry]));
  const afterByTable = new Map(afterManifest.entries.map((entry) => [entry.table, entry]));

  const changedTables = [];
  for (const tableName of REPORTED_TABLES) {
    const beforeEntry = beforeByTable.get(tableName);
    const afterEntry = afterByTable.get(tableName);
    if (!afterEntry) {
      continue;
    }
    const hashChanged =
      !beforeEntry ||
      beforeEntry.sourceSha256 !== afterEntry.sourceSha256 ||
      beforeEntry.datasetSha256 !== afterEntry.datasetSha256;
    const diff = tableDiffs[tableName];
    if (hashChanged || diff?.hasChanges) {
      changedTables.push({ tableName, beforeEntry, afterEntry, diff });
    }
  }

  const lines = [
    "## O que este PR faz",
    "",
    "Propõe a atualização automática das tabelas oficiais de IBS/CBS detectada pelo robô da NF-e: o Portal trocou o arquivo em um endereço do catálogo (`packages/dados/scripts/sources.mjs`).",
    "",
    "> [!IMPORTANT]",
    "> **Ação obrigatória do mantenedor antes de revisar e mergear:**",
    "> O job `build-update` já executou `npm run build`, `npm run typecheck`, `npm run lint` e `npm test` antes de abrir/atualizar este PR. Porém, como PRs abertos com o `GITHUB_TOKEN` padrão não disparam CI e CodeQL automaticamente (proteção anti-recursão do GitHub), **feche e reabra este PR** para acionar os checks obrigatórios do ruleset antes do merge.",
    "",
    "### Tabelas e hashes alterados",
    "",
    "| Tabela | Versão | Registros | `sourceSha256` (anterior → novo) | `datasetSha256` (anterior → novo) |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const { tableName, beforeEntry, afterEntry } of changedTables) {
    const countLabel = beforeEntry
      ? `${beforeEntry.recordCount} → ${afterEntry.recordCount}`
      : `0 → ${afterEntry.recordCount}`;
    lines.push(
      `| \`${tableName}\` | ${afterEntry.documentVersion} | ${countLabel} | ${shortHash(beforeEntry?.sourceSha256)} → ${shortHash(afterEntry.sourceSha256)} | ${shortHash(beforeEntry?.datasetSha256)} → ${shortHash(afterEntry.datasetSha256)} |`,
    );
  }

  lines.push("", "### Fontes oficiais consultadas", "");
  const seenUrls = new Set();
  for (const { afterEntry } of changedTables) {
    if (seenUrls.has(afterEntry.sourceUrl)) {
      continue;
    }
    seenUrls.add(afterEntry.sourceUrl);
    lines.push(
      `- **${afterEntry.filename}** (${afterEntry.documentVersion}, publicada em ${afterEntry.publishedAt}): ${afterEntry.sourceUrl}`,
    );
  }

  lines.push("", "### Resumo legível do diff de códigos", "");

  for (const { tableName, diff } of changedTables) {
    if (!diff || !diff.hasChanges) {
      lines.push(
        `#### Tabela \`${tableName}\` (0 incluídos, 0 removidos, 0 alterados)`,
        "",
        "- O arquivo oficial teve mudança de bytes (`sourceSha256`), sem alteração nos registros normalizados desta tabela.",
        "",
      );
      continue;
    }

    lines.push(
      `#### Tabela \`${tableName}\` (+${diff.added.length} incluídos, -${diff.removed.length} removidos, ~${diff.changed.length} alterados)`,
      "",
    );

    if (diff.added.length > 0) {
      lines.push("**Códigos incluídos:**");
      lines.push(
        ...renderListWithCap(
          diff.added,
          (item) => `- \`${item.code}\` — ${item.label}`,
          maxItemsPerSection,
        ),
        "",
      );
    }

    if (diff.removed.length > 0) {
      lines.push("**Códigos removidos:**");
      lines.push(
        ...renderListWithCap(
          diff.removed,
          (item) => `- \`${item.code}\` — ${item.label}`,
          maxItemsPerSection,
        ),
        "",
      );
    }

    if (diff.changed.length > 0) {
      lines.push("**Códigos alterados:**");
      lines.push(
        ...renderListWithCap(
          diff.changed,
          (item) => {
            const fieldList = item.fields
              .slice(0, 6)
              .map(
                (field) =>
                  `\`${field.path}\`: ${formatScalar(field.before)} → ${formatScalar(field.after)}`,
              );
            if (item.fields.length > 6) {
              fieldList.push(`… (+${item.fields.length - 6} campo(s))`);
            }
            return `- \`${item.code}\` (${item.label}): ${fieldList.join("; ")}`;
          },
          maxItemsPerSection,
        ),
        "",
      );
    }
  }

  lines.push(
    "## Checklist obrigatório",
    "",
    "- [x] `npm run build`, `npm run typecheck`, `npm run lint` e `npm test` passaram no job `build-update`.",
    "- [ ] Mantenedor fechou e reabriu este PR para disparar CI e CodeQL obrigatórios.",
    "- [x] Nenhum XML real de cliente foi adicionado (apenas fixtures sintéticas em `fixtures/`).",
    "- [x] Nenhum dado fiscal (alíquota, CST ou `cClassTrib`) foi inventado ou adicionado sem fonte oficial no manifesto de `packages/dados`.",
    "- [x] Nenhuma regra de conferência foi alterada neste PR automático.",
    "- [x] Nenhuma dependência nova foi adicionada.",
    "",
    "## Justificativa de novas dependências (se aplicável)",
    "",
    "- Nenhuma nova dependência.",
    "",
  );

  return lines.join("\n");
}
