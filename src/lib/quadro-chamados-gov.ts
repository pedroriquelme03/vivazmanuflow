/**
 * Quadro de chamados da Governança e da Zeladoria (dentro do Checklist).
 * O líder do setor aceita o chamado escolhendo quem da equipe vai fazer.
 */

export type ColunaChamadoGov = "abertos" | "atribuidos" | "andamento" | "encerrados";

export const COLUNAS_CHAMADO_GOV: { id: ColunaChamadoGov; titulo: string; ajuda: string }[] = [
  { id: "abertos", titulo: "Abertos", ajuda: "Esperando alguém aceitar e escolher quem faz." },
  { id: "atribuidos", titulo: "Atribuídos", ajuda: "Já tem quem faça; ainda não começou." },
  { id: "andamento", titulo: "Em andamento", ajuda: "Sendo feitos agora." },
  { id: "encerrados", titulo: "Concluídos", ajuda: "Concluídos ou cancelados nos últimos 30 dias." },
];

export function colunaDoChamado(status: string): ColunaChamadoGov {
  if (status === "concluida" || status === "cancelada") return "encerrados";
  if (status === "em_andamento" || status === "aguardando_validacao") return "andamento";
  if (status === "atribuida") return "atribuidos";
  return "abertos";
}

/** O que o líder pode fazer com o chamado agora. */
export function acoesDoChamado(status: string, temResponsavel: boolean) {
  const encerrado = status === "concluida" || status === "cancelada";
  return {
    atribuir: !encerrado,
    iniciar: !encerrado && temResponsavel && status !== "em_andamento",
    concluir: !encerrado && temResponsavel,
    cancelar: !encerrado,
    reabrir: encerrado,
  };
}

export type ChamadoGov = {
  id: string;
  titulo: string;
  descricao: string | null;
  prioridade: string;
  status: string;
  criado_em: string;
  atribuido_em: string | null;
  iniciado_em: string | null;
  concluido_em: string | null;
  prazo_confirmado: string | null;
  sublocal: string | null;
  motivo: string | null;
  token: string;
  solicitante: string | null;
  responsavel_equipe_id: string | null;
  responsavel: string | null;
  gov_inspecao_id: string | null;
  checklist: string | null;
  anexos: number;
};

export type DetalheChamadoGov = {
  anexos: { url: string; tipo: string }[];
  historico: { criado_em: string; status: string; observacao: string | null; quem: string | null }[];
};

export function lerDetalhe(valor: unknown): DetalheChamadoGov {
  const obj = (valor && typeof valor === "object" ? valor : {}) as Record<string, unknown>;
  const lista = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    anexos: lista(obj.anexos).filter(
      (a): a is { url: string; tipo: string } =>
        !!a && typeof a === "object" && typeof (a as { url?: unknown }).url === "string",
    ),
    historico: lista(obj.historico).filter(
      (h): h is DetalheChamadoGov["historico"][number] =>
        !!h && typeof h === "object" && typeof (h as { criado_em?: unknown }).criado_em === "string",
    ),
  };
}

/** Ordem dentro da coluna: alta primeiro, depois o mais antigo. */
export function ordenarChamados<T extends { prioridade: string; criado_em: string }>(lista: readonly T[]): T[] {
  const peso = (p: string) => (p === "alta" ? 0 : p === "media" ? 1 : 2);
  return [...lista].sort(
    (a, b) => peso(a.prioridade) - peso(b.prioridade) || a.criado_em.localeCompare(b.criado_em),
  );
}
