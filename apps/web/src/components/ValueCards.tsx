export function ValueCards() {
  return (
    <section className="value-section" aria-label="Principais recursos do Audita Reforma">
      <div className="value-grid">
        <article className="value-card">
          <div className="value-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          </div>
          <h2 className="value-card__title">Regras CR001–CR007</h2>
          <p className="value-card__text">
            Confere presença do grupo <code>IBSCBS</code>, validade e vigência de <code>CST</code> e{" "}
            <code>cClassTrib</code>, alíquotas, recálculo exato de CBS/IBS em centavos inteiros e
            totalizadores{" "}
            <code>IBSCBSTot</code>.
          </p>
        </article>

        <article className="value-card">
          <div className="value-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              <line x1="9" y1="7" x2="16" y2="7" />
              <line x1="9" y1="11" x2="16" y2="11" />
            </svg>
          </div>
          <h2 className="value-card__title">Fundamentação legal</h2>
          <p className="value-card__text">
            Cada divergência traz a base normativa verificada na{" "}
            <strong>LC 214/2025 (com redação da LC 227/2026)</strong>, NT 2025.002 v1.61 e versão
            das tabelas oficiais vigentes.
          </p>
        </article>

        <article className="value-card">
          <div className="value-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </div>
          <h2 className="value-card__title">Relatório em CSV e JSON</h2>
          <p className="value-card__text">
            Exporte localmente via navegador em CSV pronto para Excel em português (<code>;</code> +
            BOM UTF-8 + proteção contra fórmulas) ou JSON estruturado, com a fundamentação legal de
            cada divergência.
          </p>
        </article>
      </div>
    </section>
  );
}
