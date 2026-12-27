import { CALCULATOR_HASH, NEWS_HASH } from "../use-view";
import type { View } from "../use-view";

export const REPOSITORY_URL = "https://github.com/geriobrito/audita-reforma";
export const ISSUES_NEW_URL = "https://github.com/geriobrito/audita-reforma/issues/new/choose";
export const SECURITY_POLICY_URL = "https://github.com/geriobrito/audita-reforma/blob/main/SECURITY.md";
export const SECURITY_ADVISORY_URL =
  "https://github.com/geriobrito/audita-reforma/security/advisories/new";

interface SiteHeaderProps {
  readonly view: View;
}

export function SiteHeader({ view }: SiteHeaderProps) {
  return (
    <header className="topbar">
      <div className="container topbar__inner">
        <a className="brand" href="#conferir" aria-label="Audita Reforma — voltar ao topo">
          <span className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="26" height="26" fill="none">
              <rect x="2" y="2" width="24" height="24" rx="6" stroke="#ffffff" strokeWidth="1.75" />
              <path
                d="M8.5 14.5l3.5 3.5 7.5-8"
                stroke="#f5b921"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="brand__text">
            Audita <span className="brand__accent">Reforma</span>
          </span>
        </a>

        <nav className="topnav" aria-label="Navegação principal">
          <ul className="topnav__list">
            <li>
              <a className="topnav__link" href="#conferir">
                Conferir
              </a>
            </li>
            <li>
              <a
                className="topnav__link"
                href={CALCULATOR_HASH}
                aria-current={view === "calculator" ? "page" : undefined}
              >
                Calcular
              </a>
            </li>
            <li>
              <a className="topnav__link" href="#regras">
                Regras
              </a>
            </li>
            <li>
              <a
                className="topnav__link"
                href={NEWS_HASH}
                aria-current={view === "news" ? "page" : undefined}
              >
                Novidades
              </a>
            </li>
            <li>
              <a className="topnav__link" href="#sobre">
                Sobre
              </a>
            </li>
            <li className="topnav__item--contact">
              <a className="topnav__link" href="#contato">
                Contato
              </a>
            </li>
            <li className="topnav__item--external">
              <a
                className="topnav__link topnav__link--external"
                href={REPOSITORY_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Código aberto
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
