import { useState } from "react";
import { CORE_VERSION } from "@audita-reforma/core";
import type { BatchAuditReport } from "@audita-reforma/core";
import { getManifest } from "@audita-reforma/dados";
import { AboutSection } from "./components/AboutSection";
import { BatchSummaryCards } from "./components/BatchSummaryCards";
import { CalculatorPage } from "./components/CalculatorPage";
import { ContactSection } from "./components/ContactSection";
import { DropZone } from "./components/DropZone";
import { FaqSection } from "./components/FaqSection";
import { HeroSection } from "./components/HeroSection";
import { InvoiceTable } from "./components/InvoiceTable";
import { NewsPage } from "./components/NewsPage";
import { PrivacySection } from "./components/PrivacySection";
import { RulesSection } from "./components/RulesSection";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { ValueCards } from "./components/ValueCards";
import { createEmptyForm } from "./calculator-form";
import { exportReport } from "./export-file";
import type { ExportFormat } from "./export-file";
import { CALCULATOR_HASH, NEWS_HASH, useView } from "./use-view";
import type { View } from "./use-view";
import { WebBatchLimitError, auditWebFiles } from "./web-batch";
import type { WebBatchProgress, WebInputFile } from "./web-batch";

const MAIN_ANCHORS: Readonly<Record<View, string>> = {
  home: "#conferir",
  news: NEWS_HASH,
  calculator: CALCULATOR_HASH,
};

export function App() {
  const [report, setReport] = useState<BatchAuditReport | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<WebBatchProgress | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Fica aqui para a simulação não se perder quando a pessoa vai conferir um XML e volta.
  const [calculatorForm, setCalculatorForm] = useState(() => createEmptyForm());

  const view = useView();
  const manifest = getManifest();

  const handleFilesSelected = (files: readonly WebInputFile[], fromDirectory: boolean) => {
    setBatchError(null);
    setExportError(null);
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
    setExportError(null);
  };

  const handleExport = (format: ExportFormat) => {
    if (report) {
      setExportError(exportReport(report, format));
    }
  };

  return (
    <div className="page-shell">
      <a className="skip-link" href={MAIN_ANCHORS[view]}>
        Ir para o conteúdo principal
      </a>

      <SiteHeader view={view} />

      <div className="view" hidden={view !== "home"}>
        <div className="print-header" aria-hidden="true">
          <p className="print-header__title">Audita Reforma — Relatório de Conferência IBS/CBS</p>
          <p className="print-header__meta">
            Núcleo v{CORE_VERSION} · Tabelas oficiais do Portal NF-e · LC 214/2025 (LC 227/2026) · NT
            2025.002 v1.62 (NF-e) · Leiautes 1.01 e 1.02 (NFS-e nacional)
          </p>
        </div>

        <HeroSection isCompact={report !== null} />

        <main id="conferir" className="container main-content" tabIndex={-1}>
          <DropZone
            disabled={isProcessing}
            isCompact={report !== null}
            onFilesSelected={handleFilesSelected}
          />

          {isProcessing && progress && (
            <div className="status-banner" role="status" aria-live="polite">
              Conferindo notas localmente: {progress.processed} de {progress.total} arquivo(s)…
              <progress
                className="progress"
                max={progress.total}
                value={progress.processed}
                aria-hidden="true"
              />
            </div>
          )}

          {batchError && (
            <div className="error-banner" role="alert">
              <strong>Limite ou erro de entrada:</strong> {batchError}
            </div>
          )}

          {report && (
            <div className="results-stack">
              {exportError && (
                <div className="error-banner" role="alert">
                  <strong>Erro na exportação:</strong> {exportError}
                </div>
              )}
              <BatchSummaryCards
                report={report}
                onExportCsv={() => handleExport("csv")}
                onExportJson={() => handleExport("json")}
                onClear={handleClear}
              />
              <InvoiceTable report={report} />
            </div>
          )}

          <ValueCards />
          <RulesSection />
          <PrivacySection />
          <AboutSection manifest={manifest} />
          <FaqSection />
          <ContactSection />
        </main>
      </div>

      {view === "news" && <NewsPage />}
      {view === "calculator" && (
        <CalculatorPage form={calculatorForm} onChange={setCalculatorForm} />
      )}

      <SiteFooter manifest={manifest} />
    </div>
  );
}
