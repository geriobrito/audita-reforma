import { useEffect, useRef, useState } from "react";

/** Copia o texto do resultado. Se o navegador bloquear a cópia, mostra o texto já selecionado. */
export function CopyResult({ text }: { readonly text: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "blocked">("idle");
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (status === "blocked") {
      textRef.current?.focus();
      textRef.current?.select();
    }
  }, [status]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("blocked");
    }
  };

  return (
    <div className="calc-copy">
      <button type="button" className="btn btn--primary" onClick={() => void handleCopy()}>
        Copiar resultado
      </button>
      <p className="calc-copy__status" role="status">
        {status === "copied" && "Resultado copiado, com o aviso de simulação."}
        {status === "blocked" &&
          "O navegador bloqueou a cópia. O texto abaixo já está selecionado: copie por ele."}
      </p>
      {status === "blocked" && (
        <textarea
          ref={textRef}
          className="calc-copy__text"
          aria-label="Texto do resultado"
          readOnly
          rows={10}
          value={text}
        />
      )}
    </div>
  );
}
