/**
 * Escolhe a leitura mais completa entre as tentativas do workflow, cada uma em uma máquina. Leituras
 * diferentes não são somadas: a escolhida leva junto as próprias falhas, e só fica completa se uma
 * mesma tentativa leu tudo. Empate fica com a mais recente. Sem nenhuma leitura válida, null.
 */
export function chooseReading(readings) {
  return readings
    .filter(({ report }) => report !== null)
    .sort((a, b) => a.report.failures.length - b.report.failures.length || b.attempt - a.attempt)[0] ?? null;
}

export function formatChoice(readings, chosen) {
  const lines = [...readings]
    .sort((a, b) => a.attempt - b.attempt)
    .map(({ attempt, report }) =>
      report === null
        ? `- Tentativa ${attempt}: resultado inválido.`
        : `- Tentativa ${attempt}: ${report.sourceCount} fontes consultadas, ${report.failures.length} falhas.`,
    );
  const verdict =
    chosen === null
      ? "**Nenhuma tentativa terminou. Nada foi conferido.**"
      : chosen.report.complete
        ? `**Todas as fontes foram lidas na tentativa ${chosen.attempt}.**`
        : `**Leitura incompleta.** Vale a tentativa ${chosen.attempt}, com ${chosen.report.failures.length} falhas. Fonte não lida não conta como "sem mudança".`;
  return ["## Resultado das tentativas", "", ...lines, "", verdict, ""].join("\n");
}
