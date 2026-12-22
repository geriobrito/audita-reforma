import type { CbsReferenceEntry, IsoDate, LegalActEntry } from "./types.js";
import { isValidAtDate } from "./validity.js";

/**
 * Atos transcritos à mão do Diário Oficial da União. `sourceSha256` é o do PDF da página
 * indicada em `publication`, baixado de `sourceUrl`.
 */
export const LEGAL_ACTS: readonly LegalActEntry[] = [
  {
    id: "senado-resolucao-61-2026",
    title: "Resolução do Senado Federal nº 61, de 2026",
    publication: "DOU nº 233, de 11/12/2026, Seção 1, p. 4",
    publishedAt: "2026-12-11",
    collectedAt: "2026-12-21",
    sourceUrl:
      "https://pesquisa.in.gov.br/imprensa/servlet/INPDFViewer?jornal=515&pagina=4&data=11/12/2026&captchafield=firstAccess",
    sizeBytes: 752_128,
    sourceSha256: "2efb248b2e4ce04d5e0fdc77040f28aa29f28273c56984e35748f449c6d970de",
  },
];

/** As vigências não se sobrepõem: há no máximo um registro por data. */
export const CBS_REFERENCE_ENTRIES: readonly CbsReferenceEntry[] = [
  {
    sourceId: "senado-resolucao-61-2026",
    // Art. 1º: "é de 10,5% [...] para o exercício de 2027".
    referenceRateBps: 1_050,
    // Art. 2º: "é de 39,7% [...] para o exercício de 2027, observadas as exceções previstas no
    // parágrafo único do art. 472 da Lei Complementar nº 214".
    govPurchaseReductionBps: 3_970,
    validity: { start: "2027-01-01", end: "2027-12-31" },
  },
];

export function findCbsReference(isoDate: IsoDate): CbsReferenceEntry | undefined {
  return CBS_REFERENCE_ENTRIES.find((entry) => isValidAtDate(entry.validity, isoDate));
}
