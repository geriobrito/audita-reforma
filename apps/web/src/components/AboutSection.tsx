import type { DataManifest } from "@audita-reforma/dados";

interface AboutSectionProps {
  readonly manifest: DataManifest;
}

export function AboutSection({ manifest }: AboutSectionProps) {
  return (
    <section id="sobre" className="content-section" aria-labelledby="sobre-heading">
      <div className="content-section__header">
        <p className="content-section__eyebrow">SOBRE O PROJETO</p>
        <h2 id="sobre-heading" className="content-section__title">
          Ferramenta aberta feita para a rotina da contabilidade
        </h2>
      </div>

      <div className="about-grid">
        <div className="card">
          <p className="body-paragraph">
            O <strong>Audita Reforma</strong> é um projeto <em>open source</em> (licença{" "}
            <strong>MIT</strong>) mantido por um contador em <strong>Cuiabá/MT</strong>, criado para
            ajudar escritórios contábeis e equipes fiscais a conferir os novos grupos de IBS e CBS
            nos XMLs de NF-e e NFS-e durante a transição da Reforma Tributária, de forma transparente,
            reproduzível e sem expor documentos de clientes a serviços externos.
          </p>
          <p className="body-paragraph">
            Todos os códigos tributários (<code>CST</code>, <code>cClassTrib</code> e{" "}
            <code>cCredPres</code>) e a tabela de alíquotas da CBS (<code>pCBS</code>) vêm
            diretamente das planilhas oficiais publicadas no Portal NF-e (Informes Técnicos 2025.002
            e 2026.002). As listas de NBS vêm do texto da LC 214/2025. Tudo fica registrado em manifesto versionado com URL de origem, data de coleta e hash SHA-256 auditável — nenhum código ou alíquota é inventado.
          </p>
          <ul className="inline-meta-list" aria-label="Fontes oficiais embarcadas">
            {manifest.entries.map((entry) => (
              <li key={entry.id}>
                <code>{entry.table}</code>: {entry.documentVersion} ({entry.collectedAt})
              </li>
            ))}
            {manifest.legalActs.map((act) => (
              <li key={act.id}>
                {act.title}: {act.publication} ({act.collectedAt})
              </li>
            ))}
            {manifest.legalExcerpts.map((excerpt) => (
              <li key={excerpt.id}>
                {excerpt.title} ({excerpt.collectedAt})
              </li>
            ))}
          </ul>
        </div>

        <aside className="card notice-box" aria-label="Aviso de escopo e responsabilidade">
          <h3 className="notice-box__title">Escopo e aviso importante</h3>
          <p className="body-paragraph">
            O Audita Reforma é uma <strong>ferramenta de apoio à conferência técnica</strong> de
            XMLs. Ele não presta consultoria tributária, não emite parecer contábil e{" "}
            <strong>não substitui a validação oficial da SEFAZ</strong> nem a análise profissional
            responsável por cada operação.
          </p>
          <p className="body-paragraph">
            O software é distribuído sob licença MIT, no estado em que se encontra, com código
            auditável e evolução contínua acompanhando as Notas e Informes Técnicos oficiais.
          </p>
        </aside>
      </div>
    </section>
  );
}
