import { splitLegalCitations } from "@audita-reforma/core";
import type { LegalSourceFormat } from "@audita-reforma/core";

/** O Portal da NF-e baixa os arquivos em vez de abrir: o link avisa antes do clique. */
const DOWNLOAD_LABELS: Readonly<Record<LegalSourceFormat, string>> = {
  page: "",
  pdf: " (PDF)",
  spreadsheet: " (planilha)",
};

/** Texto com link para a fonte oficial em cada citação legal que tem endereço conferido. */
export function LegalText({ text }: { readonly text: string }) {
  return splitLegalCitations(text).map(({ text: part, link }, index) =>
    link ? (
      <a key={index} href={link.url} target="_blank" rel="noopener noreferrer">
        {part}
        {DOWNLOAD_LABELS[link.format]}
        <span className="sr-only"> (abre em nova aba)</span>
      </a>
    ) : (
      part
    ),
  );
}
