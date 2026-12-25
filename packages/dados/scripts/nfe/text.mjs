const MAX_CODE_LENGTH = 160;

/** Texto da fonte sem quebra de linha, crase nem sinal que feche o código ou imite um marcador. */
export function toSafeText(text, maxLength = MAX_CODE_LENGTH) {
  // eslint-disable-next-line no-control-regex -- caractere de controle é justamente o que se retira
  return text.replace(/[\u0000-\u001f\u007f`<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/** Em código, o texto não vira link, menção nem marcação. */
export function formatCode(text, maxLength) {
  const safe = toSafeText(text, maxLength);
  return safe === "" ? "vazio" : `\`${safe}\``;
}
