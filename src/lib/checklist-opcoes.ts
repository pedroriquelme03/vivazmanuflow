/**
 * Lista que aceita opção nova (ex.: "Atividade executada" da Recreação): quem preenche
 * digita, a lista filtra e, se não achar, a opção digitada vale e entra na lista.
 */

/** Para comparar sem acento, sem maiúscula e sem espaço sobrando. */
export function normalizarOpcao(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("pt-BR");
}

/** Texto limpo para gravar como opção nova: espaços juntos, primeira letra maiúscula, até 80 letras. */
export function limparOpcao(texto: string) {
  const limpo = texto.replace(/\s+/g, " ").trim().slice(0, 80);
  return limpo.charAt(0).toLocaleUpperCase("pt-BR") + limpo.slice(1);
}

/** A opção da lista igual ao que foi digitado (ignorando acento e maiúscula), se houver. */
export function opcaoExistente(opcoes: readonly string[], texto: string) {
  const alvo = normalizarOpcao(texto);
  if (!alvo) return null;
  return opcoes.find((o) => normalizarOpcao(o) === alvo) ?? null;
}

/** Opções que têm o texto digitado: primeiro as que começam com ele, depois as que contêm. */
export function filtrarOpcoes(opcoes: readonly string[], texto: string) {
  const alvo = normalizarOpcao(texto);
  if (!alvo) return [...opcoes];
  const comeca: string[] = [];
  const contem: string[] = [];
  for (const o of opcoes) {
    const n = normalizarOpcao(o);
    if (n.startsWith(alvo)) comeca.push(o);
    else if (n.includes(alvo)) contem.push(o);
  }
  return [...comeca, ...contem];
}

/** A resposta é uma opção nova (não está na lista)? */
export function ehOpcaoNova(opcoes: readonly string[], valor: string) {
  return Boolean(limparOpcao(valor)) && !opcaoExistente(opcoes, valor);
}
