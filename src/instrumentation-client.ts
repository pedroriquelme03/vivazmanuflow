/**
 * No `next dev` o SDK do Sentry não entra neste arquivo: o import
 * estático do @sentry/nextjs intercepta o fetch e quebra a navegação RSC
 * (Cadastros ficava em loading). Em produção o bundle já está pronto;
 * o init abaixo só roda com NODE_ENV=production.
 */
import { acaoDeVersaoAntiga, recarregarParaVersaoNova } from "./lib/versao-antiga";

export function onRouterTransitionStart(...args: unknown[]) {
  if (process.env.NODE_ENV !== "production") return;
  void import("./sentry.client").then((m) => m.iniciarTransicaoRota(...args));
}

if (process.env.NODE_ENV === "production") {
  void import("./sentry.client");

  // Ação chamada fora de formulário (sem passar pela tela de erro).
  window.addEventListener("unhandledrejection", (evento) => {
    if (acaoDeVersaoAntiga(evento.reason)) recarregarParaVersaoNova();
  });
}
