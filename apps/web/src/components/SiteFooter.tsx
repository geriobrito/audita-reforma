import { CORE_VERSION } from "@audita-reforma/core";
import type { DataManifest } from "@audita-reforma/dados";
import { CALCULATOR_HASH, NEWS_HASH } from "../use-view";
import { ISSUES_NEW_URL, REPOSITORY_URL, SECURITY_POLICY_URL } from "./SiteHeader";

interface SiteFooterProps {
  readonly manifest: DataManifest;
}

export function SiteFooter({ manifest }: SiteFooterProps) {
  return (
    <footer className="site-footer">
      <div className="container site-footer__grid">
        <div className="site-footer__brand-col">
          <p className="footer-brand">
            Audita <span className="brand__accent">Reforma</span>
          </p>
          <p className="footer-meta">
            Núcleo v{CORE_VERSION} · Licença MIT · Processamento 100% local no navegador.
          </p>
          <ul className="footer-tables" aria-label="Versões das tabelas oficiais carregadas">
            {manifest.entries.map((entry) => (
              <li key={entry.id}>
                <code>{entry.table}</code>: {entry.documentVersion} (coletada em{" "}
                {entry.collectedAt})
              </li>
            ))}
          </ul>
          <p className="footer-legal">
            Fundamentação: LC 214/2025 (com redação da LC 227/2026) e NT 2025.002 v1.62. Ferramenta
            open source de apoio à conferência contábil — não constitui consultoria, parecer
            contábil nem substitui a validação oficial da SEFAZ.
          </p>
        </div>

        <div className="site-footer__nav-col">
          <h2 className="footer-heading">Navegação</h2>
          <ul className="footer-links">
            <li>
              <a href="#conferir">Conferir XMLs</a>
            </li>
            <li>
              <a href={CALCULATOR_HASH}>Calculadora IBS/CBS</a>
            </li>
            <li>
              <a href="#regras">Regras de conferência</a>
            </li>
            <li>
              <a href={NEWS_HASH}>Novidades</a>
            </li>
            <li>
              <a href="#privacidade">Privacidade local</a>
            </li>
            <li>
              <a href="#sobre">Sobre o projeto</a>
            </li>
            <li>
              <a href="#faq">Perguntas frequentes</a>
            </li>
            <li>
              <a href="#contato">Contato</a>
            </li>
          </ul>
        </div>

        <div className="site-footer__nav-col">
          <h2 className="footer-heading">Projeto aberto</h2>
          <ul className="footer-links">
            <li>
              <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
                Repositório no GitHub
              </a>
            </li>
            <li>
              <a href={ISSUES_NEW_URL} target="_blank" rel="noopener noreferrer">
                Abrir issue (bug ou sugestão)
              </a>
            </li>
            <li>
              <a href={SECURITY_POLICY_URL} target="_blank" rel="noopener noreferrer">
                Política de Segurança (SECURITY.md)
              </a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
