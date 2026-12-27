import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { findClassTrib, findCst } from "@audita-reforma/dados";
import { searchClassTribs } from "../calculator-form";

interface ClassTribPickerProps {
  readonly code: string;
  readonly onChange: (code: string) => void;
}

const LIST_ID = "calc-cclasstrib-lista";
const getOptionId = (code: string): string => `calc-cclasstrib-${code}`;

/** Campo de busca com lista (padrão combobox da WAI-ARIA). A busca é local, na tabela oficial. */
export function ClassTribPicker({ code, onChange }: ClassTribPickerProps) {
  /** Texto da busca em andamento; null quando o campo mostra o código escolhido. */
  const [query, setQuery] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = findClassTrib(code);
  const cst = selected && findCst(selected.cst);
  const options = isOpen ? searchClassTribs(query ?? "") : [];
  const active = options[activeIndex];

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [activeIndex, isOpen]);

  const open = () => {
    if (!isOpen) {
      const index = searchClassTribs(query ?? "").findIndex((entry) => entry.code === code);
      setActiveIndex(Math.max(index, 0));
      setIsOpen(true);
    }
  };
  const close = () => {
    setIsOpen(false);
    setQuery(null);
  };
  const choose = (nextCode: string) => {
    onChange(nextCode);
    close();
  };

  const handleQuery = (text: string) => {
    setQuery(text);
    setActiveIndex(0);
    setIsOpen(true);
    if (text === "") {
      onChange("");
    }
  };

  const handleBlur = () => {
    // Quem digita o código inteiro e segue adiante já escolheu.
    const typed = findClassTrib(query?.trim() ?? "");
    if (typed) {
      onChange(typed.code);
    }
    close();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        if (!isOpen) {
          open();
        } else if (options.length > 0) {
          const step = event.key === "ArrowDown" ? 1 : -1;
          setActiveIndex((activeIndex + step + options.length) % options.length);
        }
        break;
      case "Enter":
        if (active) {
          event.preventDefault();
          choose(active.code);
        }
        break;
      case "Escape":
        if (isOpen) {
          event.preventDefault();
          close();
        }
        break;
    }
  };

  return (
    <div className="calc-field">
      <label className="calc-field__label" htmlFor="calc-cclasstrib">
        cClassTrib
      </label>
      <div className="calc-picker">
        <input
          id="calc-cclasstrib"
          className="calc-field__control"
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          placeholder="Código ou palavra, como “medicamentos”"
          aria-expanded={isOpen}
          aria-controls={isOpen ? LIST_ID : undefined}
          aria-autocomplete="list"
          aria-activedescendant={active ? getOptionId(active.code) : undefined}
          aria-describedby="calc-cclasstrib-ajuda"
          value={query ?? (selected ? `${selected.code} — ${selected.name}` : "")}
          onFocus={(event) => event.currentTarget.select()}
          onClick={open}
          onChange={(event) => handleQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        />
        {isOpen && options.length > 0 && (
          <ul
            ref={listRef}
            id={LIST_ID}
            className="calc-picker__list"
            role="listbox"
            aria-label="cClassTrib da tabela oficial"
            // O clique na lista não pode tirar o foco do campo antes da escolha.
            onMouseDown={(event) => event.preventDefault()}
          >
            {options.map((entry, index) => (
              <li
                key={entry.code}
                id={getOptionId(entry.code)}
                className="calc-picker__option"
                role="option"
                aria-selected={index === activeIndex}
                onClick={() => choose(entry.code)}
              >
                <strong>{entry.code}</strong> {entry.name}
              </li>
            ))}
          </ul>
        )}
        {isOpen && options.length === 0 && (
          <p className="calc-picker__list calc-picker__empty">
            Nenhum cClassTrib encontrado na tabela oficial.
          </p>
        )}
      </div>
      <p className="sr-only" role="status">
        {isOpen ? `${options.length} código(s) na lista` : ""}
      </p>
      <p id="calc-cclasstrib-ajuda" className="calc-field__hint">
        {selected && cst ? (
          <>
            <strong>
              CST {cst.code} ({cst.description})
            </strong>
            . {selected.description}
          </>
        ) : (
          "Busque pelo código ou por uma palavra. O CST é preenchido pelo código escolhido."
        )}
      </p>
    </div>
  );
}
