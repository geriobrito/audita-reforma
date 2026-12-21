import { useState } from "react";
import { CORE_VERSION } from "@audita-reforma/core";
import type { BatchAuditReport } from "@audita-reforma/core";
import { getManifest } from "@audita-reforma/dados";
import { BatchSummaryCards } from "./components/BatchSummaryCards";
import { DropZone } from "./components/DropZone";
import { InvoiceTable } from "./components/InvoiceTable";
import { downloadReportLocally } from "./export-file";
import { WebBatchLimitError, auditWebFiles } from "./web-batch";
import type { WebBatchProgress, WebInputFile } from "./web-batch";

const REPOSITORY_URL = "https://github.com/geriobrito/audita-reforma";

export function App() {
  const [report, setReport] = useState<BatchAuditReport | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<WebBatchProgress | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  const manifest = getManifest();

  const handleFilesSelected = (files: readonly WebInputFile[], fromDirectory: boolean) => {
    setBatchError(null);
    setIsProcessing(true);
    setProgress({ processed: 0, total: files.length });

    void auditWebFiles(files, {
      fromDirectory,
      onProgress: (nextProgress) => setProgress(nextProgress),
    })
      .then((nextReport) => {
        setReport(nextReport);
      })
      .catch((err: unknown) => {
        if (err instanceof WebBatchLimitError) {
          setBatchError(`[${err.code}] ${err.message}`);
        } else {
          setBatchError("Não foi possível concluir a leitura do lote selecionado.");
        }
      })
      .finally(() => {
        setIsProcessing(false);
        setProgress(null);
      });
  };

  const handleClear = () => {
    setReport(null);
    setBatchError(null);
  };

  return (
    <div className="page-shell">
      <a className="skip-link" href="#conteudo-principal">
        Ir para o conteúdo principal
      </a>

      <header className="site-header">
        <div className="container site-header__inner">
          <div>
            <p className="brand-kicker">Auditoria fiscal da Reforma Tributária</p>
            <h1 className="brand-title">Audita Reforma</h1>
            <p className="brand-description">
              Conferência gratuita e local de XMLs de NF-e (modelo 55) para IBS e CBS (regras CR001
              a CR006).
            </p>
          </div>

          <aside className="privacy-box" aria-label="Garantia de privacidade local">
            <p className="privacy-box__badge">
              <span aria-hidden="true">●</span> 100% no seu navegador — nenhum dado sai desta máquina
            </p>
            <p className="privacy-box__text">
              Os XMLs, nomes de arquivos e resultados não são enviados para nenhum servidor. Sem
              analytics, sem fontes externas e com bloqueio técnico de rede na página.
            </p>
            <details className="privacy-box__details">
              <summary>Como verificar esta garantia</summary>
              <p>
                Abra as Ferramentas do Desenvolvedor (F12 → aba <strong>Rede/Network</strong>) ao
                conferir suas notas: zero requisições são feitas. Em produção, a Content Security
                Policy define <code>connect-src &apos;none&apos;</code>, impedindo tecnicamente
                qualquer envio pela página.
              </p>
            </details>
          </aside>
        </div>
      </header>

      <main id="conteudo-principal" className="container main-content" tabIndex={-1}>
        <DropZone disabled={isProcessing} onFilesSelected={handleFilesSelected} />

        {isProcessing && progress && (
          <div className="status-banner" role="status" aria-live="polite">
            Conferindo notas localmente: {progress.processed} de {progress.total} arquivo(s)…
          </div>
        )}

        {batchError && (
          <div className="error-banner" role="alert">
            <strong>Limite ou erro de entrada:</strong> {batchError}
          </div>
        )}

        {report && (
          <>
            <BatchSummaryCards
              report={report}
              onExportCsv={() => downloadReportLocally(report, "csv")}
              onExportJson={() => downloadReportLocally(report, "json")}
              onClear={handleClear}
            />
            <InvoiceTable report={report} />
          </>
        )}
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <div>
            <p className="footer-title">
              Audita Reforma · Núcleo v{CORE_VERSION} · Tabelas oficiais Portal NF-e
            </p>
            <ul className="footer-tables">
              {manifest.entries.map((entry) => (
                <li key={entry.id}>
                  <code>{entry.table}</code>: {entry.documentVersion} (coletada em{" "}
                  {entry.collectedAt})
                </li>
              ))}
            </ul>
            <p className="footer-legal">
              Fundamentação: LC 214/2025 (com redação da LC 227/2026) e NT 2025.002 v1.61. Ferramenta
              de apoio à conferência contábil; não substitui a validação oficial da SEFAZ.
            </p>
          </div>
          <div className="footer-links">
            <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
              Código-fonte no GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
