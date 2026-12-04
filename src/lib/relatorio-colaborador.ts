import {
  fmtDataHora,
  fmtDataIso,
  fmtDuracao,
  minutosEntre,
  type RelatorioDoc,
} from "@/lib/relatorio-exportar";

/** Uma atividade (chamado) feita por um colaborador. */
export type AtividadeColaborador = {
  id: string;
  titulo: string;
  status: string;
  prioridade: string;
  criado_em: string;
  atribuido_em: string | null;
  iniciado_em: string | null;
  concluido_em: string | null;
  sublocal: string | null;
  motivo_nao_conclusao: string | null;
  colaborador_id: string | null;
  colaborador: { nome: string } | null;
  local: { nome: string; setor?: { nome: string } | null } | null;
  propriedade: { nome: string } | null;
  projeto: { nome: string } | null;
};

/** "concluidas": concluídas no período. "recebidas": atribuídas no período (qualquer status). */
export type ModoAtividades = "concluidas" | "recebidas";

export const STATUS_LABEL: Record<string, string> = {
  aberta: "Aberta",
  atribuida: "Atribuída",
  em_andamento: "Em andamento",
  aguardando_validacao: "Aguardando validação",
  concluida: "Concluída",
  cancelada: "Cancelada",
};

export const PRIORIDADE_LABEL: Record<string, string> = {
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

/** Tempo de execução: do início (ou da atribuição) até a conclusão. */
export function tempoExecucao(a: AtividadeColaborador): number | null {
  return minutosEntre(a.iniciado_em ?? a.atribuido_em, a.concluido_em);
}

/** Tempo total: da abertura do chamado até a conclusão. */
export function tempoTotal(a: AtividadeColaborador): number | null {
  return minutosEntre(a.criado_em, a.concluido_em);
}

export function localDaAtividade(a: AtividadeColaborador): string {
  return [a.propriedade?.nome, a.local?.nome, a.sublocal].filter(Boolean).join(" / ");
}

export type ResumoColaborador = {
  colaboradorId: string;
  nome: string;
  total: number;
  concluidas: number;
  /** Soma dos tempos de execução das concluídas, em minutos. */
  tempoTotalMin: number;
  tempoMedioMin: number | null;
  /** Concluídas com tempo medido (para a média). */
  comTempo: number;
};

/** Agrupa por colaborador, em ordem alfabética. */
export function resumoPorColaborador(itens: AtividadeColaborador[]): ResumoColaborador[] {
  const mapa = new Map<string, ResumoColaborador>();
  for (const a of itens) {
    const id = a.colaborador_id ?? "—";
    const r =
      mapa.get(id) ??
      ({
        colaboradorId: id,
        nome: a.colaborador?.nome ?? "Sem colaborador",
        total: 0,
        concluidas: 0,
        tempoTotalMin: 0,
        tempoMedioMin: null,
        comTempo: 0,
      } satisfies ResumoColaborador);
    r.total += 1;
    if (a.status === "concluida") {
      r.concluidas += 1;
      const t = tempoExecucao(a);
      if (t != null) {
        r.tempoTotalMin += t;
        r.comTempo += 1;
      }
    }
    mapa.set(id, r);
  }
  return [...mapa.values()]
    .map((r) => ({
      ...r,
      tempoMedioMin: r.comTempo > 0 ? Math.round(r.tempoTotalMin / r.comTempo) : null,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Data usada para ordenar e mostrar, conforme o modo. */
export function dataReferencia(a: AtividadeColaborador, modo: ModoAtividades): string {
  return (modo === "concluidas" ? a.concluido_em : a.atribuido_em) ?? a.criado_em;
}

/** Atividades de um colaborador, da mais antiga para a mais nova. */
export function ordenarAtividades(
  itens: AtividadeColaborador[],
  modo: ModoAtividades,
): AtividadeColaborador[] {
  return [...itens].sort((a, b) =>
    dataReferencia(a, modo).localeCompare(dataReferencia(b, modo)),
  );
}

export const COLUNAS_ATIVIDADES = [
  "Nº",
  "Atividade",
  "Local",
  "Setor",
  "Prioridade",
  "Status",
  "Aberto em",
  "Início",
  "Conclusão",
  "Tempo de execução",
  "Tempo total",
];

export function linhaAtividade(a: AtividadeColaborador, n: number) {
  const titulo = a.projeto?.nome ? `${a.titulo} (Projeto: ${a.projeto.nome})` : a.titulo;
  const status =
    a.status === "concluida" || !a.motivo_nao_conclusao
      ? (STATUS_LABEL[a.status] ?? a.status)
      : `${STATUS_LABEL[a.status] ?? a.status} — ${a.motivo_nao_conclusao}`;
  return [
    n,
    titulo,
    localDaAtividade(a),
    a.local?.setor?.nome ?? "",
    PRIORIDADE_LABEL[a.prioridade] ?? a.prioridade,
    status,
    fmtDataHora(a.criado_em),
    fmtDataHora(a.iniciado_em ?? a.atribuido_em),
    fmtDataHora(a.concluido_em),
    fmtDuracao(tempoExecucao(a)),
    fmtDuracao(tempoTotal(a)),
  ];
}

/** Monta o documento do relatório (PDF/Excel), uma tabela por colaborador. */
export function montarRelatorioColaborador(
  itens: AtividadeColaborador[],
  opcoes: { inicio: string; fim: string; modo: ModoAtividades; filtros: string[] },
): RelatorioDoc {
  const resumo = resumoPorColaborador(itens);
  const total = resumo.reduce(
    (acc, r) => ({
      total: acc.total + r.total,
      concluidas: acc.concluidas + r.concluidas,
      tempo: acc.tempo + r.tempoTotalMin,
      comTempo: acc.comTempo + r.comTempo,
    }),
    { total: 0, concluidas: 0, tempo: 0, comTempo: 0 },
  );
  const umSo = resumo.length === 1 ? resumo[0] : null;
  const periodo = `Período: ${fmtDataIso(opcoes.inicio)} a ${fmtDataIso(opcoes.fim)} — ${
    opcoes.modo === "concluidas"
      ? "atividades concluídas no período"
      : "atividades recebidas no período"
  }`;

  const secoes: RelatorioDoc["secoes"] = [];
  if (!umSo) {
    secoes.push({
      titulo: "Resumo por colaborador",
      colunas: ["Colaborador", "Atividades", "Concluídas", "Tempo trabalhado", "Tempo médio"],
      direita: [1, 2, 3, 4],
      linhas: resumo.map((r) => [
        r.nome,
        r.total,
        r.concluidas,
        fmtDuracao(r.tempoTotalMin),
        fmtDuracao(r.tempoMedioMin),
      ]),
      rodape: [
        "Total",
        total.total,
        total.concluidas,
        fmtDuracao(total.tempo),
        fmtDuracao(total.comTempo > 0 ? total.tempo / total.comTempo : null),
      ],
      vazio: "Nenhuma atividade no período.",
    });
  }
  for (const r of resumo) {
    const doColab = ordenarAtividades(
      itens.filter((a) => (a.colaborador_id ?? "—") === r.colaboradorId),
      opcoes.modo,
    );
    secoes.push({
      titulo: `Atividades — ${r.nome}`,
      colunas: COLUNAS_ATIVIDADES,
      direita: [0, 9, 10],
      linhas: doColab.map((a, i) => linhaAtividade(a, i + 1)),
      rodape: [
        "",
        `${r.total} atividade(s), ${r.concluidas} concluída(s)`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        fmtDuracao(r.tempoTotalMin),
        "",
      ],
    });
  }
  if (resumo.length === 0) {
    secoes.push({
      titulo: "Atividades",
      colunas: COLUNAS_ATIVIDADES,
      linhas: [],
      vazio: "Nenhuma atividade no período.",
    });
  }

  return {
    titulo: umSo
      ? `Relatório de atividades — ${umSo.nome}`
      : "Relatório de atividades por colaborador",
    subtitulo: periodo,
    filtros: opcoes.filtros,
    resumo: [
      ["Atividades", total.total],
      ["Concluídas", total.concluidas],
      ["Tempo trabalhado (soma da execução)", fmtDuracao(total.tempo) || "0min"],
      [
        "Tempo médio por atividade",
        fmtDuracao(total.comTempo > 0 ? total.tempo / total.comTempo : null) || "—",
      ],
    ],
    secoes,
  };
}
