import type { BatchAuditReport, BatchInvoiceReport } from "../types.js";
import {
  formatBigIntCentsBrl,
  formatIssuedAtPtBr,
  formatLegalBasisSummary,
  formatStatusLabel,
  formatTaxId,
} from "./format-helpers.js";

function formatIssuerLine(invoice: BatchInvoiceReport): string {
  const doc = formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType);
  if (doc === "-" && !invoice.issuerName) {
    return "-";
  }
  if (invoice.issuerName && doc !== "-") {
    return `${doc} — ${invoice.issuerName}`;
  }
  return invoice.issuerName ?? doc;
}

function formatInvoiceBlock(invoice: BatchInvoiceReport): string {
  const lines: string[] = [];
  lines.push(`[${formatStatusLabel(invoice.status)}] ${invoice.displayPath}`);
  lines.push(`  Chave de acesso : ${invoice.accessKey ?? "-"}`);
  lines.push(`  Emitente        : ${formatIssuerLine(invoice)}`);
  lines.push(`  Data de emissão : ${formatIssuedAtPtBr(invoice.issuedAt)}`);

  if (invoice.error) {
    lines.push(`  Erro [${invoice.error.code}]: ${invoice.error.message}`);
    return lines.join("\n");
  }

  if (invoice.findings.length > 0) {
    lines.push(`  Divergências (${invoice.findings.length}):`);
    for (const finding of invoice.findings) {
      const itemLabel = finding.itemNumber !== null ? `Item ${finding.itemNumber}` : "Total da NF-e";
      const sevLabel = finding.severity === "error" ? "erro" : "alerta";
      lines.push(`    - [${finding.ruleCode}] (${sevLabel}) ${itemLabel} | Campo: ${finding.field}`);
      lines.push(`      Mensagem: ${finding.message}`);
      if (finding.expected !== null || finding.found !== null) {
        const diffPart =
          finding.differenceCents !== undefined
            ? ` | Diferença: ${formatBigIntCentsBrl(finding.differenceCents, { showPositiveSign: true })}`
            : "";
        lines.push(
          `      Esperado: ${finding.expected ?? "-"} | Encontrado: ${finding.found ?? "-"}${diffPart}`,
        );
      }
      lines.push(`      Fundamentação: ${formatLegalBasisSummary(finding.legalBasis)}`);
    }
  }

  if (invoice.notices.length > 0) {
    lines.push(`  Avisos — não conferido (${invoice.notices.length}):`);
    for (const notice of invoice.notices) {
      const itemLabel = notice.itemNumber !== null ? `Item ${notice.itemNumber}` : "Documento";
      lines.push(`    - [${notice.code}] ${itemLabel} (${notice.group}): ${notice.message}`);
    }
  }

  return lines.join("\n");
}

export function formatReportAsText(report: BatchAuditReport): string {
  const lines: string[] = [];
  const tablesInfo = report.dataTables
    .map((entry) => `${entry.table}=${entry.documentVersion}`)
    .join(", ");

  lines.push(`Audita Reforma CLI v${report.cliVersion} (núcleo v${report.coreVersion})`);
  lines.push(`Tabelas oficiais: ${tablesInfo}`);
  lines.push("=".repeat(72));

  if (report.invoices.length === 0) {
    lines.push("Nenhum arquivo XML encontrado.");
  } else {
    for (const invoice of report.invoices) {
      lines.push(formatInvoiceBlock(invoice));
      lines.push("");
    }
  }

  const s = report.summary;
  lines.push("=".repeat(72));
  lines.push("RESUMO FINAL");
  lines.push(`  Total de notas     : ${s.totalInvoices}`);
  lines.push(`  OK                 : ${s.okCount}`);
  lines.push(`  Com divergências   : ${s.divergentCount}`);
  lines.push(`  Não conferidas     : ${s.notCheckedCount}`);
  lines.push(`  Erros              : ${s.errorCount}`);
  lines.push(
    `  Soma diferenças IBS (itens): ${formatBigIntCentsBrl(s.totalIbsDifferenceCents, { showPositiveSign: true })}`,
  );
  lines.push(
    `  Soma diferenças CBS (itens): ${formatBigIntCentsBrl(s.totalCbsDifferenceCents, { showPositiveSign: true })}`,
  );

  return `${lines.join("\n")}\n`;
}

export function formatSavedFileNotice(outputPath: string, report: BatchAuditReport): string {
  const s = report.summary;
  return [
    `Relatório gravado em: ${outputPath}`,
    `Resumo: ${s.totalInvoices} nota(s) | OK: ${s.okCount} | Divergências: ${s.divergentCount} | Não conferidas: ${s.notCheckedCount} | Erros: ${s.errorCount}`,
    `Diferenças (itens): IBS ${formatBigIntCentsBrl(s.totalIbsDifferenceCents, { showPositiveSign: true })} | CBS ${formatBigIntCentsBrl(s.totalCbsDifferenceCents, { showPositiveSign: true })}`,
  ].join("\n") + "\n";
}
