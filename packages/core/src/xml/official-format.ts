/**
 * Formatos do esquema oficial da NF-e (PL_010i v1.03) para os campos que o relatório exibe. O XML
 * é entrada hostil: valor fora do formato pode ter megabytes e nunca é repetido na saída.
 */
const ACCESS_KEY_ID = /^NFe([0-9]{6}[0-9A-Z]{12}[0-9]{26})$/;
const CNPJ = /^[0-9A-Z]{12}[0-9]{2}$/;
const CPF = /^[0-9]{11}$/;
const INVOICE_NUMBER = /^[1-9][0-9]{0,8}$/;
const SERIES = /^(?:0|[1-9][0-9]{0,2})$/;
const MAX_NAME_LENGTH = 60;

const CODE_FORMATS = {
  CST: { pattern: /^[0-9]{3}$/, digits: 3 },
  cClassTrib: { pattern: /^[0-9]{6}$/, digits: 6 },
  cCredPres: { pattern: /^[0-9]{2}$/, digits: 2 },
} as const;

export type OfficialCodeName = keyof typeof CODE_FORMATS;

/** Chave de acesso contida no atributo Id de infNFe, ou null se ele não tem o formato oficial. */
export function readAccessKey(id: string | null): string | null {
  return id === null ? null : (ACCESS_KEY_ID.exec(id)?.[1] ?? null);
}

function keepIfMatches(value: string | null, pattern: RegExp): string | null {
  return value !== null && pattern.test(value) ? value : null;
}

export const readCnpj = (value: string | null): string | null => keepIfMatches(value, CNPJ);
export const readCpf = (value: string | null): string | null => keepIfMatches(value, CPF);
export const readInvoiceNumber = (value: string | null): string | null =>
  keepIfMatches(value, INVOICE_NUMBER);
export const readSeries = (value: string | null): string | null => keepIfMatches(value, SERIES);

/** Nome cortado no tamanho máximo do esquema oficial, com reticências quando há corte. */
export function limitName(name: string | null): string | null {
  if (name === null || name.length <= MAX_NAME_LENGTH) {
    return name;
  }
  // Dois elementos por caractere bastam para não cortar um par substituto ao meio.
  const characters = Array.from(name.slice(0, (MAX_NAME_LENGTH + 1) * 2));
  return characters.length <= MAX_NAME_LENGTH
    ? name
    : `${characters.slice(0, MAX_NAME_LENGTH).join("")}…`;
}

export function describeModel(model: string): string {
  return /^[0-9]{2}$/.test(model) ? model : "fora do formato oficial";
}

function describeInvalidFormat(name: OfficialCodeName): string {
  return `fora do formato oficial (${CODE_FORMATS[name].digits} dígitos)`;
}

/** Código como exibido em "encontrado": o próprio valor, ou a indicação de formato inválido. */
export function describeCode(name: OfficialCodeName, code: string): string {
  return CODE_FORMATS[name].pattern.test(code) ? code : describeInvalidFormat(name);
}

/** Código como exibido no meio da mensagem: `"999"`, ou a indicação de formato inválido. */
export function quoteCode(name: OfficialCodeName, code: string): string {
  return CODE_FORMATS[name].pattern.test(code) ? `"${code}"` : describeInvalidFormat(name);
}
