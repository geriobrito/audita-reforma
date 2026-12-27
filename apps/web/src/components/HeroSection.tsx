import { CALCULATOR_HASH } from "../use-view";

interface HeroSectionProps {
  /** Com resultado na tela, a abertura encolhe para o resumo subir. */
  readonly isCompact: boolean;
}

export function HeroSection({ isCompact }: HeroSectionProps) {
  return (
    <section
      className={`hero${isCompact ? " hero--compact" : ""}`}
      aria-labelledby="hero-heading"
    >
      <div className="container hero__inner">
        <p className="hero__eyebrow">AUDITORIA FISCAL DA REFORMA TRIBUTÁRIA</p>
        <h1 id="hero-heading" className="hero__title">
          Confira IBS e CBS dos seus XMLs, sem enviar nada para servidor.
        </h1>
        <p className="hero__subtitle">
          Audite lotes de NF-e (modelo 55) e de NFS-e do padrão nacional diretamente no navegador, com
          fundamentação legal verificada e exportação imediata em CSV ou JSON.
        </p>

        <ul className="hero__badges" aria-label="Garantias principais da ferramenta">
          <li className="hero-badge hero-badge--privacy">
            <span aria-hidden="true">✓</span> 100% no seu navegador
          </li>
          <li className="hero-badge">
            <span aria-hidden="true">◆</span> Open source · MIT
          </li>
          <li className="hero-badge">
            <span aria-hidden="true">§</span> Tabelas oficiais do Portal NF-e
          </li>
        </ul>

        <p className="hero__call">
          Ainda não tem o XML? <a href={CALCULATOR_HASH}>Simule uma operação</a>
        </p>
      </div>
    </section>
  );
}
