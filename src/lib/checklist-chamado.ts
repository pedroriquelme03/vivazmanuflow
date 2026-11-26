/**
 * Situação do chamado de manutenção aberto pelo checklist, do jeito que a
 * Governança precisa ver: ainda não enviado, aberto, em andamento ou concluído.
 */

export type SituacaoChamado = "nao_enviado" | "aberto" | "andamento" | "concluido" | "cancelado";

export const ROTULO_SITUACAO: Record<SituacaoChamado, string> = {
  nao_enviado: "Ainda não enviado",
  aberto: "Aberto na manutenção",
  andamento: "Manutenção trabalhando",
  concluido: "Concluído pela manutenção",
  cancelado: "Cancelado pela manutenção",
};

/** Fundo e texto do selo de cada situação (aberto chama atenção; concluído é verde). */
export const COR_SITUACAO: Record<SituacaoChamado, string> = {
  nao_enviado: "bg-slate-100 text-slate-600",
  aberto: "bg-red-100 text-red-800",
  andamento: "bg-amber-100 text-amber-800",
  concluido: "bg-emerald-100 text-emerald-800",
  cancelado: "bg-slate-200 text-slate-700",
};

/**
 * Situação pelo status do chamado na Manutenção. Sem chamado (não enviado ou o
 * banco ainda sem o SQL): "nao_enviado", a não ser que alguém marcou como resolvido.
 */
export function situacaoChamado(
  statusDemanda: string | null | undefined,
  temChamado: boolean,
  resolvidoNoChecklist = false,
): SituacaoChamado {
  if (statusDemanda === "concluida") return "concluido";
  if (statusDemanda === "cancelada") return "cancelado";
  if (statusDemanda === "em_andamento" || statusDemanda === "aguardando_validacao" || statusDemanda === "atribuida") {
    return "andamento";
  }
  if (statusDemanda === "aberta" || temChamado) return resolvidoNoChecklist ? "concluido" : "aberto";
  return resolvidoNoChecklist ? "concluido" : "nao_enviado";
}

/** Ainda depende da manutenção (conta como chamado em aberto nos relatórios). */
export function chamadoPendente(s: SituacaoChamado) {
  return s === "aberto" || s === "andamento";
}

/** Fotos do chamado: até este tanto por item. */
export const MAX_FOTOS_CHAMADO = 5;
