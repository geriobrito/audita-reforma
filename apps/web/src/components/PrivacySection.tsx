export function PrivacySection() {
  return (
    <section id="privacidade" className="content-section" aria-labelledby="privacidade-heading">
      <div className="content-section__header">
        <p className="content-section__eyebrow">PRIVACIDADE VERIFICÁVEL</p>
        <h2 id="privacidade-heading" className="content-section__title">
          Como funciona a privacidade no navegador
        </h2>
        <p className="content-section__lead">
          XML de nota fiscal contém dados sensíveis dos seus clientes. No Audita Reforma, a
          privacidade não depende de confiança em política de texto: ela é imposta tecnicamente pelo
          próprio navegador.
        </p>
      </div>

      <div className="privacy-grid">
        <div className="card">
          <h3 className="card-subheading">Garantias técnicas aplicadas</h3>
          <ul className="check-list">
            <li>
              <strong>Processamento 100% em memória local:</strong> o parser XML, as regras CR001 a
              CR006, as tabelas oficiais e os exportadores CSV/JSON rodam no seu computador. Nenhum
              XML, nome de arquivo ou resultado sai da máquina.
            </li>
            <li>
              <strong>Bloqueio de rede via CSP (<code>connect-src &apos;none&apos;</code>):</strong>{" "}
              a Content Security Policy em produção impede que a página faça qualquer requisição
              HTTP, conexão WebSocket ou envio de telemetria em segundo plano.
            </li>
            <li>
              <strong>Zero telemetria e zero recurso de terceiro:</strong> sem Google Analytics, sem
              fontes externas, sem scripts externos e sem cookies de rastreamento.
            </li>
            <li>
              <strong>Exportação offline via <code>Blob</code>:</strong> os arquivos CSV e JSON são
              montados localmente e salvos direto pelo navegador, sem passar por servidor.
            </li>
          </ul>
        </div>

        <div className="card card--accent">
          <h3 className="card-subheading">Como conferir você mesmo em 30 segundos</h3>
          <ol className="steps-list">
            <li>
              Pressione <strong>F12</strong> (ou clique com o botão direito →{" "}
              <strong>Inspecionar</strong>) para abrir as Ferramentas do Desenvolvedor.
            </li>
            <li>
              Acesse a aba <strong>Rede</strong> (<em>Network</em>) e clique no ícone de limpar o
              registro.
            </li>
            <li>
              Arraste uma pasta de XMLs para a área de conferência e exporte o relatório em CSV ou
              JSON.
            </li>
            <li>
              Observe o painel de Rede: <strong>zero requisições</strong> serão registradas. Você
              pode até desconectar a internet depois de carregar a página e continuar conferindo
              normalmente.
            </li>
          </ol>
        </div>
      </div>
    </section>
  );
}
