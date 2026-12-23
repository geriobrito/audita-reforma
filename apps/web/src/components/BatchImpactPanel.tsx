import { describeBatchImpact } from "@audita-reforma/core";
import type { BatchAuditReport } from "@audita-reforma/core";

/** Impacto em reais das divergências, no topo do resumo do lote. */
export function BatchImpactPanel({ report }: { readonly report: BatchAuditReport }) {
  const impact = describeBatchImpact(report);
  if (impact === null) {
    return null;
  }
  const { rows, headline, explanation, caveats } = impact;

  return (
    <div className="impact">
      <div className={`impact__panel${rows.length === 0 ? " impact__panel--empty" : ""}`}>
        <h3 id="impact-heading" className="impact__title">
          Impacto das divergências
        </h3>
        {rows.length > 0 && (
          <table className="impact__table" aria-labelledby="impact-heading">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Tributo</span>
                </th>
                <th scope="col">Líquida</th>
                <th scope="col">Absoluta</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ label, net, absolute }) => (
                <tr key={label} className={label === "Total" ? "impact__total" : undefined}>
                  <th scope="row">{label}</th>
                  <td>{net}</td>
                  <td>{absolute}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="impact__text">
          <p className="impact__headline">{headline}</p>
          {explanation !== null && <p>{explanation}</p>}
          {rows.length > 0 && (
            <p className="impact__footnote">
              Líquida: o que foi destacado a mais compensa o que foi destacado a menos. Absoluta:
              soma tudo, sem compensar. O recálculo usa a base e a alíquota informadas na nota. Não
              entram os totais da nota (<code>CR006</code> e <code>CR106</code>, exceto o total do IBS na
              NFS-e), a alíquota nominal (<code>CR007</code> e <code>CR107</code>) nem a base da NFS-e (
              <code>CR108</code>). Nota repetida entra uma vez só.
            </p>
          )}
        </div>
      </div>
      {caveats.length > 0 && (
        <div className="omission-note">
          <strong>O impacto pode estar incompleto:</strong>
          <ul className="impact__caveats">
            {caveats.map((caveat) => (
              <li key={caveat}>{caveat}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
