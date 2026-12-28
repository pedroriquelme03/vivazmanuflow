/**
 * A resposta da página foi cortada no meio (sinal ruim, celular bloqueado
 * durante o carregamento). Não é defeito da tela: basta carregar de novo.
 * Só as mensagens exatas do Chrome e do React, para não esconder outros erros.
 */
export function conexaoCortada(erro: unknown): boolean {
  if (!(erro instanceof Error)) return false;
  const mensagem = erro.message.trim();
  return (
    (erro.name === "TypeError" && mensagem === "network error") ||
    (erro.name === "Error" && mensagem === "Connection closed.")
  );
}
