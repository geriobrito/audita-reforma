import { formatIssuedAtPtBr } from "@audita-reforma/core";
import { releaseNotes } from "virtual:release-notes";
import type { ReleaseNotePart } from "../release-notes/parse-changelog";
import { REPOSITORY_URL } from "./SiteHeader";

const CHANGELOG_URL = `${REPOSITORY_URL}/blob/main/CHANGELOG.md`;

function renderPart(part: ReleaseNotePart, index: number) {
  switch (part.kind) {
    case "strong":
      return <strong key={index}>{part.text}</strong>;
    case "code":
      return <code key={index}>{part.text}</code>;
    case "text":
      return part.text;
  }
}

export function NewsPage() {
  return (
    <>
      <section className="hero hero--news" aria-labelledby="novidades-heading">
        <div className="container hero__inner">
          <h1 id="novidades-heading" className="hero__title">
            Novidades
          </h1>
          <p className="hero__subtitle">O que mudou na conferência das suas notas, versão a versão.</p>
        </div>
      </section>

      <main
        id="novidades"
        className="container main-content news"
        aria-labelledby="novidades-heading"
        tabIndex={-1}
      >
        {releaseNotes.map(({ version, date, items }, noteIndex) => (
          <article key={version} className="card" aria-labelledby={`versao-${version}`}>
            <header className="news__head">
              <h2 id={`versao-${version}`} className="section-title">
                Versão {version}
              </h2>
              {noteIndex === 0 && <span className="news__latest">Mais recente</span>}
              <time className="news__date" dateTime={date}>
                {formatIssuedAtPtBr(date)}
              </time>
            </header>
            <ul className="news__list">
              {items.map((parts, itemIndex) => (
                <li key={itemIndex}>{parts.map(renderPart)}</li>
              ))}
            </ul>
          </article>
        ))}

        <div className="news__actions">
          <a className="btn btn--primary" href="#conferir">
            Ir para a conferência
          </a>
          <a
            className="btn btn--secondary"
            href={CHANGELOG_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ver o registro técnico no GitHub
          </a>
        </div>
      </main>
    </>
  );
}
