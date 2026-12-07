import {
  DESTINOS_CHAMADO,
  ROTULO_DESTINO,
  lerDestino,
  paraDestino,
  type DestinoChamado,
} from "./ambiente-equipe";

/**
 * Situação do chamado aberto pelo checklist (Manutenção, TI, Governança ou Zeladoria),
 * do jeito que quem aplica precisa ver: ainda não enviado, aberto, em andamento ou concluído.
 */

export type SituacaoChamado = "nao_enviado" | "aberto" | "andamento" | "concluido" | "cancelado";

/** Situação sem dizer o setor (quando há chamados de setores diferentes juntos). */
export const ROTULO_SITUACAO: Record<SituacaoChamado, string> = {
  nao_enviado: "Ainda não enviado",
  aberto: "Aberto",
  andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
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

/** Ainda depende do setor que recebeu (conta como chamado em aberto nos relatórios). */
export function chamadoPendente(s: SituacaoChamado) {
  return s === "aberto" || s === "andamento";
}

/** Fotos do chamado: até este tanto por item. */
export const MAX_FOTOS_CHAMADO = 5;

/** Situação com o setor que recebeu: "Aberto na Governança", "Zeladoria trabalhando"... */
export function rotuloSituacao(s: SituacaoChamado, destino?: string | null): string {
  const setor = ROTULO_DESTINO[lerDestino(destino) ?? "manutencao"];
  switch (s) {
    case "nao_enviado":
      return "Ainda não enviado";
    case "aberto":
      return `Aberto na ${setor}`;
    case "andamento":
      return `${setor} trabalhando`;
    case "concluido":
      return `Concluído pela ${setor}`;
    case "cancelado":
      return `Cancelado pela ${setor}`;
  }
}

/**
 * Quantos chamados vão para cada setor, em texto: "2 para a Manutenção e 1 para a
 * Governança". Vazio quando não há nenhum.
 */
export function resumoPorDestino(destinos: readonly (string | null | undefined)[]): string {
  const contagem = new Map<DestinoChamado, number>();
  for (const d of destinos) {
    const destino = lerDestino(d) ?? "manutencao";
    contagem.set(destino, (contagem.get(destino) ?? 0) + 1);
  }
  const partes = DESTINOS_CHAMADO.filter((d) => contagem.has(d)).map(
    (d) => `${contagem.get(d)} ${paraDestino(d)}`,
  );
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}
