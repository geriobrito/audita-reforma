import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, KeyboardEvent } from "react";
import { extractDroppedFiles } from "../drop-entries";
import { browserFileToWebInput } from "../web-batch";
import type { WebInputFile } from "../web-batch";

interface DropZoneProps {
  readonly disabled: boolean;
  /** Com resultado na tela, a área vira uma faixa para enviar outro lote. */
  readonly isCompact: boolean;
  readonly onFilesSelected: (files: readonly WebInputFile[], fromDirectory: boolean) => void;
}

export function DropZone({ disabled, isCompact, onFilesSelected }: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const dirInput = dirInputRef.current;
    if (dirInput) {
      dirInput.setAttribute("webkitdirectory", "");
      dirInput.setAttribute("directory", "");
    }
  }, []);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>, fromDirectory: boolean) => {
    const fileList = event.target.files;
    if (fileList && fileList.length > 0) {
      const inputs = Array.from(fileList).map((file) => browserFileToWebInput(file));
      onFilesSelected(inputs, fromDirectory);
    }
    // Permite reselecionar o mesmo arquivo/pasta imediatamente
    event.target.value = "";
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) {
      return;
    }
    void extractDroppedFiles(event.dataTransfer).then(({ files, fromDirectory }) => {
      if (files.length > 0) {
        onFilesSelected(files, fromDirectory);
      }
    });
  };

  const handleZoneKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      fileInputRef.current?.click();
    }
  };

  const zoneClassName = [
    "dropzone",
    isDragging && "dropzone--active",
    disabled && "dropzone--disabled",
    isCompact && "dropzone--compact",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className="card card--upload" aria-labelledby="upload-heading">
      <div
        className={zoneClassName}
        tabIndex={disabled ? -1 : 0}
        role="region"
        aria-labelledby="upload-heading"
        aria-describedby="upload-limits-hint"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onKeyDown={handleZoneKeyDown}
      >
        <div className="dropzone__icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="28"
            height="28"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="12" y1="18" x2="12" y2="12" />
            <polyline points="9 15 12 12 15 15" />
          </svg>
        </div>

        <h2 id="upload-heading" className="dropzone__title">
          {isDragging ? (
            "Solte para conferir"
          ) : isCompact ? (
            "Conferir outro lote"
          ) : (
            <>
              Arraste XMLs ou pastas de <span className="nowrap">NF-e</span> (modelo 55) e{" "}
              <span className="nowrap">NFS-e</span> nacional para conferir
            </>
          )}
        </h2>
        <p className="dropzone__subtitle">
          O processamento ocorre exclusivamente na memória do seu navegador, sem upload e sem
          chamadas de rede.
        </p>

        <div className="dropzone__actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            Selecionar XMLs
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={disabled}
            onClick={() => dirInputRef.current?.click()}
          >
            Selecionar pasta
          </button>
        </div>

        <div id="upload-limits-hint" className="dropzone__limits">
          <ul className="limit-list" aria-label="Limites de segurança">
            <li>
              até <strong>5 MiB</strong> por XML
            </li>
            <li>
              até <strong>5.000</strong> arquivos por lote
            </li>
            <li>
              até <strong>250 MiB</strong> por lote
            </li>
            <li>
              <code>.zip</code> não é aceito: descompacte antes
            </li>
          </ul>
          <p className="dropzone__hint">
            O relatório detalha até 200.000 ocorrências; acima disso, as somas e os contadores
            continuam completos.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          accept=".xml,application/xml,text/xml"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => handleFileChange(e, false)}
        />
        <input
          ref={dirInputRef}
          type="file"
          className="sr-only"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => handleFileChange(e, true)}
        />
      </div>
    </section>
  );
}
