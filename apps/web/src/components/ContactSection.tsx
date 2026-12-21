import {
  ISSUES_NEW_URL,
  REPOSITORY_URL,
  SECURITY_ADVISORY_URL,
  SECURITY_POLICY_URL,
} from "./SiteHeader";

export function ContactSection() {
  return (
    <section id="contato" className="content-section" aria-labelledby="contato-heading">
      <div className="content-section__header">
        <p className="content-section__eyebrow">CANAL ABERTO</p>
        <h2 id="contato-heading" className="content-section__title">
          Contato e contribuições
        </h2>
        <p className="content-section__lead">
          Para preservar sua privacidade e manter o projeto 100% estático e auditável, este site não
          possui formulário nem backend. Toda a comunicação técnica acontece pelos canais públicos
          ou privados do GitHub.
        </p>
      </div>

      <div className="contact-grid">
        <article className="contact-card">
          <h3 className="contact-card__title">Bugs, dúvidas e sugestões de regras</h3>
          <p className="contact-card__text">
            Encontrou uma divergência inesperada, quer sugerir uma nova regra de conferência ou
            tirar dúvida sobre o funcionamento da ferramenta? Use as issues do repositório.
          </p>
          <p className="contact-card__warning">
            <strong>Importante:</strong> nunca anexe XML real de cliente em issues públicas. Use
            sempre dados fictícios ou anonimizados.
          </p>
          <a
            className="btn btn--primary btn--pill contact-card__cta"
            href={ISSUES_NEW_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir issue no GitHub
          </a>
        </article>

        <article className="contact-card">
          <h3 className="contact-card__title">Reporte privado de segurança</h3>
          <p className="contact-card__text">
            Se identificar uma vulnerabilidade de segurança no parser XML, na CLI ou no site,{" "}
            <strong>não abra issue pública</strong>. Utilize o canal privado de avisos de segurança
            descrito no <code>SECURITY.md</code>.
          </p>
          <div className="contact-card__links">
            <a
              className="btn btn--secondary btn--pill"
              href={SECURITY_ADVISORY_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Reportar vulnerabilidade
            </a>
            <a
              className="inline-link"
              href={SECURITY_POLICY_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ler SECURITY.md
            </a>
          </div>
        </article>

        <article className="contact-card">
          <h3 className="contact-card__title">Código-fonte e auditoria</h3>
          <p className="contact-card__text">
            Inspecione o motor de regras, o manifesto das tabelas oficiais, os testes automatizados
            e a CLI em lote diretamente no repositório aberto sob licença MIT.
          </p>
          <a
            className="btn btn--secondary btn--pill contact-card__cta"
            href={REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Acessar repositório no GitHub
          </a>
        </article>
      </div>
    </section>
  );
}
