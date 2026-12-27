import { useRef, useState } from "react";
import { CORE_VERSION } from "@audita-reforma/core";
import type { ContextConfirmation } from "@audita-reforma/core";
import { getManifest } from "@audita-reforma/dados";
import { AboutSection } from "./components/AboutSection";
import { BatchSummaryCards } from "./components/BatchSummaryCards";
import { CalculatorPage } from "./components/CalculatorPage";
import { ContactSection } from "./components/ContactSection";
import { ContextPanel } from "./components/ContextPanel";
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
import { applyConfirmations, countChangedNotes, createContextBatch } from "./context-batch";
import type { ContextBatch } from "./context-batch";
import type { GivenAnswer } from "./context-questions";
import { exportReport } from "./export-file";
import type { ExportFormat } from "./export-file";
import { CALCULATOR_HASH, NEWS_HASH, useView } from "./use-view";
import type { View } from "./use-view";
import { WebBatchLimitError, auditWebFiles } from "./web-batch";
import type { AuditedNote, WebBatchProgress, WebInputFile } from "./web-batch";

const MAIN_ANCHORS: Readonly<Record<View, string>> = {
  home: "#conferir",
  news: NEWS_HASH,
  calculator: CALCULATOR_HASH,
};

export function App() {
  // Lote e respostas ficam só aqui, na memória da página.
  const [batch, setBatch] = useState<ContextBatch | null>(null);
  const [answers, setAnswers] = useState<readonly GivenAnswer[]>([]);
  const [contextStatus, setContextStatus] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const nextAnswerId = useRef(1);
  /** Muda quando o lote é trocado ou limpo: uma conferência que terminar depois é descartada. */
  const [batchNumber, setBatchNumber] = useState(0);
  const latestBatchNumber = useRef(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<WebBatchProgress | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Fica aqui para a simulação não se perder quando a pessoa vai conferir um XML e volta.
  const [calculatorForm, setCalculatorForm] = useState(() => createEmptyForm());

  const view = useView();
  const report = batch?.report ?? null;
  const manifest = getManifest();

  const openBatch = (nextBatch: ContextBatch | null) => {
    latestBatchNumber.current += 1;
    setBatchNumber(latestBatchNumber.current);
    setBatch(nextBatch);
    setAnswers([]);
    setContextStatus("");
    setIsApplying(false);
  };

  const applyAnswers = (nextAnswers: readonly GivenAnswer[], action: string) => {
    if (batch === null) {
      return;
    }
    setIsApplying(true);
    setContextStatus("Conferindo de novo as notas atingidas…");
    void applyConfirmations(
      batch,
      nextAnswers.map(({ confirmation }) => confirmation),
    ).then((nextBatch) => {
      if (batchNumber !== latestBatchNumber.current) {
        return;
      }
      const changed = countChangedNotes(batch.report, nextBatch.report);
      setBatch(nextBatch);
      setAnswers(nextAnswers);
      setContextStatus(
        `${action} ${changed === 0 ? "Nenhuma nota mudou de resultado." : changed === 1 ? "1 nota mudou de resultado." : `${changed} notas mudaram de resultado.`}`,
      );
      setIsApplying(false);
    });
  };

  const handleAnswer = (issuerKey: string, confirmation: ContextConfirmation) => {
    const id = nextAnswerId.current;
    nextAnswerId.current += 1;
    applyAnswers([...answers, { id, issuerKey, confirmation }], "Resposta aplicada.");
  };

  const handleFilesSelected = (files: readonly WebInputFile[], fromDirectory: boolean) => {
    setBatchError(null);
    setExportError(null);
    setIsProcessing(true);
    setProgress({ processed: 0, total: files.length });

    const notes: AuditedNote[] = [];
    void auditWebFiles(files, {
      fromDirectory,
      onAudited: (note) => notes.push(note),
      onProgress: (nextProgress) => setProgress(nextProgress),
    })
      .then((nextReport) => {
        openBatch(createContextBatch(nextReport, notes));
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
    openBatch(null);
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

          {batch && report && (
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
              <ContextPanel
                key={batchNumber}
                batch={batch}
                answers={answers}
                isBusy={isApplying || isProcessing}
                status={contextStatus}
                onAnswer={handleAnswer}
                onUndo={(answerId) =>
                  applyAnswers(
                    answers.filter(({ id }) => id !== answerId),
                    "Resposta desfeita.",
                  )
                }
                onUndoAll={() => applyAnswers([], "Todas as respostas foram desfeitas.")}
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
