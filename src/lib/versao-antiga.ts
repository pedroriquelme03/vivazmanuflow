/**
 * Tela aberta antes de um deploy chama uma Server Action que o servidor novo
 * não tem mais ("Server Action ... was not found on the server").
 * Não é defeito do código: basta recarregar para pegar a versão nova.
 */

const NOME_ERRO = "UnrecognizedActionError";
const CHAVE = "vivaz-recarregou-versao";
/** Evita laço de recarga se o erro voltar logo depois. */
const INTERVALO_MS = 30_000;

export function acaoDeVersaoAntiga(erro: unknown): boolean {
  if (!erro || typeof erro !== "object") return false;
  const nome = (erro as { name?: unknown }).name;
  return nome === NOME_ERRO;
}

/** Recarrega a página uma vez a cada 30s. Devolve true se recarregou. */
export function recarregarParaVersaoNova(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const ultima = Number(window.sessionStorage.getItem(CHAVE) ?? 0);
    if (Date.now() - ultima < INTERVALO_MS) return false;
    window.sessionStorage.setItem(CHAVE, String(Date.now()));
  } catch {
    /* sessionStorage bloqueado: recarrega mesmo assim */
  }
  window.location.reload();
  return true;
}
