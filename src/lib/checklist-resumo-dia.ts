/**
 * Resumo do dia do Checklist (para a administradora revisar todo dia): quantos
 * checklists, a nota média, as objeções (itens "Não") de cada local e quais são,
 * e os chamados abertos para a manutenção.
 */
import { emAberto } from "./checklist-inspecao";
import { notaPonderada } from "./checklist-regras";

export type InspecaoDoDia = {
  id: string;
  status: string;
  checklist: string;
  /** "UH 1002", o nome da área, ou null (checklist sem local). */
  local: string | null;
  colaborador: string | null;
  aplicador: string | null;
  respostas: { resposta: string | null; pergunta: string; peso: number; chamados: number }[];
};

export type ObjecaoDoLocal = {
  local: string;
  total: number;
  itens: { pergunta: string; checklist: string; inspecaoId: string; comChamado: boolean }[];
};

/** Nota da vistoria com o peso de cada pergunta (null quando não tem item Sim/Não). */
export function notaDaInspecao(i: Pick<InspecaoDoDia, "respostas">) {
  return notaPonderada(i.respostas.map((r) => ({ resposta: r.resposta, peso: r.peso })));
}

export function resumoDoDia(lista: readonly InspecaoDoDia[]) {
  const validas = lista.filter((i) => i.status !== "cancelada");
  const finalizadas = validas.filter((i) => i.status === "finalizada");
  const notas = finalizadas.map(notaDaInspecao).filter((n): n is number => n !== null);
  const media = notas.length ? Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10 : null;

  const porLocal = new Map<string, ObjecaoDoLocal>();
  let objecoes = 0;
  let chamados = 0;
  for (const i of validas) {
    for (const r of i.respostas) {
      chamados += r.chamados;
      if (r.resposta !== "nao") continue;
      objecoes += 1;
      const local = i.local ?? i.checklist;
      const linha = porLocal.get(local) ?? { local, total: 0, itens: [] };
      linha.total += 1;
      linha.itens.push({ pergunta: r.pergunta, checklist: i.checklist, inspecaoId: i.id, comChamado: r.chamados > 0 });
      porLocal.set(local, linha);
    }
  }

  return {
    finalizadas: finalizadas.length,
    emAberto: validas.filter((i) => emAberto(i.status)).length,
    media,
    objecoes,
    chamados,
    /** Locais com mais objeções primeiro. */
    objecoesPorLocal: [...porLocal.values()].sort(
      (a, b) => b.total - a.total || a.local.localeCompare(b.local, "pt-BR", { numeric: true }),
    ),
  };
}
