import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const NEWS_HASH = "#novidades";
export const CALCULATOR_HASH = "#calculadora";

export type View = "home" | "news" | "calculator";

const TITLES: Readonly<Record<View, string>> = {
  home: "Audita Reforma — Conferência local de IBS e CBS em NF-e e NFS-e",
  news: "Novidades — Audita Reforma",
  calculator: "Calculadora IBS/CBS — Audita Reforma",
};

function readHash(): string {
  return typeof window === "undefined" ? "" : window.location.hash;
}

export function getView(hash: string): View {
  switch (hash) {
    case NEWS_HASH:
      return "news";
    case CALCULATOR_HASH:
      return "calculator";
    default:
      return "home";
  }
}

/**
 * Tela aberta, conforme o endereço. A conferência continua montada por trás das outras, para o lote
 * aberto não se perder.
 */
export function useView(): View {
  const [hash, setHash] = useState(readHash);
  const view = getView(hash);
  const shownView = useRef(view);
  const homeScrollY = useRef(0);

  useEffect(() => {
    const handleHashChange = () => {
      const nextHash = readHash();
      if (shownView.current === "home" && getView(nextHash) !== "home") {
        homeScrollY.current = window.scrollY;
      }
      setHash(nextHash);
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useLayoutEffect(() => {
    document.title = TITLES[view];
    if (shownView.current === view) {
      return;
    }
    shownView.current = view;

    // O navegador tenta rolar até a âncora antes de a tela trocar; aqui ela já está visível.
    const target = document.getElementById(hash.slice(1));
    if (view !== "home") {
      window.scrollTo({ top: 0, behavior: "instant" });
      target?.focus({ preventScroll: true });
    } else if (target) {
      target.scrollIntoView({ behavior: "instant" });
      target.focus({ preventScroll: true });
    } else {
      window.scrollTo({ top: homeScrollY.current, behavior: "instant" });
    }
  }, [hash, view]);

  return view;
}
