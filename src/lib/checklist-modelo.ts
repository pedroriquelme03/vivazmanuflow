/**
 * Modelo do checklist:
 *   * checklist — avaliação: nota, quem é avaliado, onde se aplica, chamado no "Não";
 *   * registro  — só anota dados (ex.: atividades da Recreação): sem nota, sem
 *                 avaliado e sem local; preenche e já registra o próximo.
 */
export type ModeloChecklist = "checklist" | "registro";

export const MODELOS: { valor: ModeloChecklist; rotulo: string; descricao: string; exemplo: string }[] = [
  {
    valor: "checklist",
    rotulo: "Checklist",
    descricao: "Avalia: tem nota, quem é avaliado, local e chamado para manutenção no “Não”.",
    exemplo: "Ex.: revisão de UH, auditoria, ronda.",
  },
  {
    valor: "registro",
    rotulo: "Registro",
    descricao: "Só anota dados, sem nota e sem avaliado. Dá para registrar várias vezes por dia, uma atrás da outra.",
    exemplo: "Ex.: atividades da Recreação, medições, entregas.",
  },
];

export function modeloDo(p: { modelo?: string | null } | null | undefined): ModeloChecklist {
  return p?.modelo === "registro" ? "registro" : "checklist";
}

export function ehRegistro(p: { modelo?: string | null } | null | undefined) {
  return modeloDo(p) === "registro";
}

type ColaboradorRef = { nome: string; setor_id: string; ativo?: boolean; usuario_id?: string | null };

/**
 * Opções da pergunta "Pessoa da equipe": os colaboradores ativos do setor escolhido
 * na pergunta (ou do setor do checklist), em ordem alfabética, sem repetir nome.
 */
export function pessoasDoSetor(colaboradores: readonly ColaboradorRef[], setorId: string | null | undefined) {
  const vistos = new Set<string>();
  return colaboradores
    .filter((c) => c.setor_id === setorId && c.ativo !== false)
    .map((c) => c.nome.trim())
    .filter((nome) => {
      const chave = nome.toLocaleLowerCase("pt-BR");
      if (!nome || vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Quem está preenchendo já vem marcado, se estiver na lista (pela conta ou pelo nome). */
export function pessoaPadrao(
  eu: { id: string; nome: string },
  colaboradores: readonly ColaboradorRef[],
  setorId: string | null | undefined,
) {
  const doSetor = colaboradores.filter((c) => c.setor_id === setorId && c.ativo !== false);
  const pelaConta = doSetor.find((c) => c.usuario_id && c.usuario_id === eu.id);
  if (pelaConta) return pelaConta.nome.trim();
  const peloNome = doSetor.find((c) => c.nome.trim().toLocaleLowerCase("pt-BR") === eu.nome.trim().toLocaleLowerCase("pt-BR"));
  return peloNome?.nome.trim() ?? "";
}

/** Muda a posição de um item numa lista (para subir, descer e arrastar perguntas). */
export function mover<T>(lista: readonly T[], de: number, para: number): T[] {
  if (de === para || de < 0 || de >= lista.length) return [...lista];
  const nova = [...lista];
  const [item] = nova.splice(de, 1);
  nova.splice(Math.max(0, Math.min(para, nova.length)), 0, item);
  return nova;
}

/** Ordens novas (1, 2, 3...) só para quem mudou de lugar. */
export function novasOrdens<T extends { id: string; ordem: number }>(lista: readonly T[]) {
  return lista.flatMap((item, i) => (item.ordem === i + 1 ? [] : [{ id: item.id, ordem: i + 1 }]));
}
