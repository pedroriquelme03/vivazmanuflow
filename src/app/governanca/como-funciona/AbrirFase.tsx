"use client";

import { useEffect } from "react";

/** Ao clicar num cartão de fase (#fase-N), abre o detalhe daquela fase. */
export function AbrirFase() {
  useEffect(() => {
    function abrir() {
      const alvo = document.getElementById(window.location.hash.slice(1));
      if (alvo instanceof HTMLDetailsElement) alvo.open = true;
    }
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, []);
  return null;
}
