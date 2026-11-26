/**
 * Fechamento do mês para o RH: a média das notas de cada colaborador avaliado.
 * A nota de cada checklist é a mesma que aparece no fim dele (com o peso das
 * perguntas). Checklist sem nota (ex.: registro da Recreação) não entra.
 */
import { notaProdutividade } from "./governanca";

export type VistoriaDoMes = {
  colaboradorId: string;
  colaborador: string;
  setor: string | null;
  nota: number | null;
  /** Itens respondidos "Não" (objeções). */
  nao: number;
};

export type FechamentoColaborador = {
  id: string;
  nome: string;
  setor: string | null;
  vistorias: number;
  nao: number;
  /** Média das notas do mês (0 a 100, uma casa). */
  media: number;
  menor: number;
  maior: number;
  /** Nota de produtividade (100 a 300) da planilha do RH. */
  produtividade: number;
};

export function fechamentoDoMes(vistorias: readonly VistoriaDoMes[]): FechamentoColaborador[] {
  const mapa = new Map<string, { nome: string; setor: string | null; notas: number[]; nao: number }>();
  for (const v of vistorias) {
    if (v.nota === null) continue;
    const linha = mapa.get(v.colaboradorId) ?? { nome: v.colaborador, setor: v.setor, notas: [], nao: 0 };
    linha.notas.push(v.nota);
    linha.nao += v.nao;
    mapa.set(v.colaboradorId, linha);
  }
  return [...mapa.entries()]
    .map(([id, l]) => {
      const media = Math.round((l.notas.reduce((s, n) => s + n, 0) / l.notas.length) * 10) / 10;
      return {
        id,
        nome: l.nome,
        setor: l.setor,
        vistorias: l.notas.length,
        nao: l.nao,
        media,
        menor: Math.min(...l.notas),
        maior: Math.max(...l.notas),
        produtividade: notaProdutividade(media),
      };
    })
    .sort((a, b) => (a.setor ?? "").localeCompare(b.setor ?? "", "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Média geral do mês (de todos os checklists com nota), para o cabeçalho. */
export function mediaGeral(linhas: readonly FechamentoColaborador[]) {
  const total = linhas.reduce((s, l) => s + l.vistorias, 0);
  if (!total) return null;
  return Math.round((linhas.reduce((s, l) => s + l.media * l.vistorias, 0) / total) * 10) / 10;
}
