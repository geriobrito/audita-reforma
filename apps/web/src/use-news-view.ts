import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const NEWS_HASH = "#novidades";

const HOME_TITLE = "Audita Reforma — Conferência local de IBS e CBS em NF-e e NFS-e";
const NEWS_TITLE = "Novidades — Audita Reforma";

function readHash(): string {
  return typeof window === "undefined" ? "" : window.location.hash;
}

/**
 * Diz se a tela Novidades está aberta, conforme o endereço (#novidades). A conferência continua
 * montada por trás, para o lote aberto não se perder.
 */
export function useNewsView(): boolean {
  const [hash, setHash] = useState(readHash);
  const isNews = hash === NEWS_HASH;
  const wasNews = useRef(isNews);
  const homeScrollY = useRef(0);

  useEffect(() => {
    const handleHashChange = () => {
      const nextHash = readHash();
      if (nextHash === NEWS_HASH) {
        homeScrollY.current = window.scrollY;
      }
      setHash(nextHash);
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useLayoutEffect(() => {
    document.title = isNews ? NEWS_TITLE : HOME_TITLE;
    if (wasNews.current === isNews) {
      return;
    }
    wasNews.current = isNews;

    // O navegador tenta rolar até a âncora antes de a tela trocar; aqui ela já está visível.
    const target = document.getElementById(hash.slice(1));
    if (isNews) {
      window.scrollTo({ top: 0, behavior: "instant" });
      target?.focus({ preventScroll: true });
    } else if (target) {
      target.scrollIntoView({ behavior: "instant" });
      target.focus({ preventScroll: true });
    } else {
      window.scrollTo({ top: homeScrollY.current, behavior: "instant" });
    }
  }, [hash, isNews]);

  return isNews;
}
