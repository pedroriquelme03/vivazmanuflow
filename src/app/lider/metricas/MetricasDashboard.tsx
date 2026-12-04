"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database, Enums } from "@/lib/database.types";
import type { AmbienteEquipe } from "@/lib/ambiente-equipe";
import { recursoAmbienteAusente } from "@/lib/ambiente-equipe";
import { GrupoFiltros } from "@/components/GrupoFiltros";
import { BotoesExportar } from "@/components/BotoesExportar";
import { fmtDataIso, nomeArquivo, type RelatorioDoc } from "@/lib/relatorio-exportar";
import { AbasRelatorios } from "./AbasRelatorios";
import {
  horasDoDia,
  picoHorario,
  volumeErrosSentry,
  volumeLocaisDigitados,
} from "@/lib/metricas-ti";

type MetricasArgs = Database["public"]["Functions"]["metricas"]["Args"];

type Metricas = {
  total_criadas: number;
  concluidas: number;
  abertas_agora: number;
  canceladas: number;
  tempo_medio_min: number | null;
  sla_total: number;
  sla_cumprido: number;
  por_prioridade: { prioridade: string; total: number; tempo_medio_min: number | null }[];
  por_setor: { setor: string; total: number }[];
  por_local: { local: string; total: number }[];
  por_sublocal?: { local: string; total: number }[];
  por_sistema?: { sistema: string; total: number }[];
  erros_sentry?: number;
  ocorrencias_sentry?: number;
  por_erro_sentry?: { sistema: string; chamados: number; ocorrencias: number }[];
  ranking: {
    nome: string;
    total: number;
    rotina?: number;
    projetos?: number;
    tempo_medio_min: number | null;
    pct_prazo: number | null;
  }[];
  por_hora: { hora: number; total: number }[];
  por_dia_semana: { dow: number; total: number }[];
  // Campos do SQL 20261202120000_metricas_projetos.sql (ausentes antes de rodar).
  atrasadas_agora?: number;
  tempo_ate_atribuir_min?: number | null;
  por_tipo?: TipoResumo[];
  por_projeto?: ProjetoResumo[];
  por_status?: { status: string; total: number }[];
  por_dia?: { dia: string; criadas: number; concluidas: number }[];
  idade_abertas?: { faixa: string; total: number }[];
  etapas?: {
    ate_pegar_min: number | null;
    ate_comecar_min: number | null;
    execucao_min: number | null;
    total_min: number | null;
  };
};

type TipoResumo = {
  tipo: "rotina" | "projeto";
  total: number;
  concluidas: number;
  abertas: number;
  canceladas: number;
  tempo_medio_min: number | null;
  sla_total: number;
  sla_cumprido: number;
};

type ProjetoResumo = {
  projeto: string;
  total: number;
  concluidas: number;
  abertas: number;
  tempo_medio_min: number | null;
  pct_prazo: number | null;
};

const SQL_PROJETOS = "supabase/migrations/20261202120000_metricas_projetos.sql";

type Opcao = { id: string; nome: string };
type LocalOpcao = { id: string; nome: string; propriedade_id: string };
type SetorOpcao = { id: string; nome: string; propriedade_id: string | null };

type ColunaQuadro =
  | ""
  | Enums<"demanda_status">
  | "arquivado";

type Filtros = {
  inicio: string;
  fim: string;
  colaboradorId: string;
  setorId: string;
  propriedadeId: string;
  localId: string;
  prioridade: "" | Enums<"demanda_prioridade">;
  tipo: "" | "rotina" | "projeto";
  projetoId: string;
  status: ColunaQuadro;
};

function hojeSp() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

function somarDias(iso: string, dias: number) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().slice(0, 10);
}

function diasEntre(inicio: string, fim: string) {
  const a = Date.parse(`${inicio.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${fim.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}

/** Período do mesmo tamanho, terminando no dia antes do início. */
function periodoAnterior(inicio: string, fim: string) {
  const dias = diasEntre(inicio, fim);
  return { inicio: somarDias(inicio, -dias), fim: somarDias(inicio, -1) };
}

function periodoPadrao() {
  const fim = hojeSp();
  return { inicio: somarDias(fim, -30), fim };
}

/** Começo e fim do dia civil em São Paulo, para a função metricas. */
function intervaloSp(inicio: string, fim: string) {
  return {
    p_inicio: new Date(`${inicio}T00:00:00-03:00`).toISOString(),
    p_fim: new Date(`${fim}T23:59:59.999-03:00`).toISOString(),
  };
}

const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const PRIO_LABEL: Record<string, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };

const COLUNAS_STATUS: { valor: ColunaQuadro; rotulo: string }[] = [
  { valor: "aberta", rotulo: "Abertas" },
  { valor: "atribuida", rotulo: "Atribuídas" },
  { valor: "em_andamento", rotulo: "Em andamento" },
  { valor: "aguardando_validacao", rotulo: "Validação" },
  { valor: "concluida", rotulo: "Concluídas" },
  { valor: "arquivado", rotulo: "Arquivado" },
  { valor: "cancelada", rotulo: "Canceladas" },
];

const STATUS_FILTRO_LABEL: Record<string, string> = Object.fromEntries(
  COLUNAS_STATUS.map((c) => [c.valor, c.rotulo]),
);

const METRICAS_ZERADAS: Metricas = {
  total_criadas: 0,
  concluidas: 0,
  abertas_agora: 0,
  canceladas: 0,
  tempo_medio_min: null,
  sla_total: 0,
  sla_cumprido: 0,
  por_prioridade: [],
  por_setor: [],
  por_local: [],
  por_sublocal: [],
  por_sistema: [],
  erros_sentry: 0,
  ocorrencias_sentry: 0,
  por_erro_sentry: [],
  ranking: [],
  por_hora: [],
  por_dia_semana: [],
};

function filtrosPadrao(): Filtros {
  return {
    ...periodoPadrao(),
    colaboradorId: "",
    setorId: "",
    propriedadeId: "",
    localId: "",
    prioridade: "",
    tipo: "",
    projetoId: "",
    status: "",
  };
}

function pct(parte: number, total: number): number | null {
  return total > 0 ? Math.round((parte / total) * 100) : null;
}

function fmtDia(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** Relatório padrão (PDF/Excel) com os números da tela. */
function montarRelatorioIndicadores(
  d: Metricas,
  op: { inicio: string; fim: string; filtros: string[] },
): RelatorioDoc {
  const t = (v: number | null | undefined) => (v == null ? "—" : fmtMin(v));
  const p = (v: number | null | undefined) => (v == null ? "—" : `${v}%`);
  const resumo: NonNullable<RelatorioDoc["resumo"]> = [
    ["Chamados criados no período", d.total_criadas],
    ["Concluídos", d.concluidas],
    ["Taxa de conclusão", p(pct(d.concluidas, d.total_criadas))],
    ["Abertos agora", d.abertas_agora],
    ["Cancelados", d.canceladas],
    ["SLA cumprido", `${p(pct(d.sla_cumprido, d.sla_total))} (${d.sla_cumprido} de ${d.sla_total})`],
    ["Tempo médio de execução", t(d.tempo_medio_min)],
  ];
  if (d.atrasadas_agora != null) resumo.push(["Atrasados agora", d.atrasadas_agora]);
  if (d.tempo_ate_atribuir_min !== undefined) {
    resumo.push(["Tempo médio até alguém pegar", t(d.tempo_ate_atribuir_min)]);
  }
  const secoes: RelatorioDoc["secoes"] = [];
  if (d.etapas) {
    secoes.push({
      titulo: "Tempo médio de cada etapa",
      colunas: ["Etapa", "Tempo médio"],
      direita: [1],
      linhas: [
        ["Esperando alguém pegar", t(d.etapas.ate_pegar_min)],
        ["Pegou até começar", t(d.etapas.ate_comecar_min)],
        ["Execução", t(d.etapas.execucao_min)],
        ["Total (abertura até conclusão)", t(d.etapas.total_min)],
      ],
    });
  }
  secoes.push({
    titulo: "Por prioridade",
    colunas: ["Prioridade", "Chamados", "Tempo médio"],
    direita: [1, 2],
    linhas: d.por_prioridade.map((r) => [
      PRIO_LABEL[r.prioridade] ?? r.prioridade,
      r.total,
      t(r.tempo_medio_min),
    ]),
  });
  if (d.por_status) {
    secoes.push({
      titulo: "Por status",
      colunas: ["Status", "Chamados"],
      direita: [1],
      linhas: d.por_status.map((r) => [STATUS_FILTRO_LABEL[r.status] ?? r.status, r.total]),
    });
  }
  secoes.push(
    {
      titulo: "Ranking de colaboradores",
      colunas: ["Colaborador", "Concluídos", "Rotina", "Projetos", "Tempo médio", "No prazo"],
      direita: [1, 2, 3, 4, 5],
      linhas: d.ranking.map((r) => [
        r.nome,
        r.total,
        r.rotina ?? "",
        r.projetos ?? "",
        t(r.tempo_medio_min),
        p(r.pct_prazo),
      ]),
    },
    {
      titulo: "Por setor",
      colunas: ["Setor", "Chamados"],
      direita: [1],
      linhas: d.por_setor.map((r) => [r.setor, r.total]),
    },
    {
      titulo: "Por local",
      colunas: ["Local", "Chamados"],
      direita: [1],
      linhas: d.por_local.map((r) => [r.local, r.total]),
    },
  );
  if (d.por_sublocal && d.por_sublocal.length > 0) {
    secoes.push({
      titulo: "Por sublocal",
      colunas: ["Sublocal", "Chamados"],
      direita: [1],
      linhas: d.por_sublocal.map((r) => [r.local, r.total]),
    });
  }
  if (d.por_projeto && d.por_projeto.length > 0) {
    secoes.push({
      titulo: "Por projeto",
      colunas: ["Projeto", "Chamados", "Concluídos", "Abertos", "Tempo médio", "No prazo"],
      direita: [1, 2, 3, 4, 5],
      linhas: d.por_projeto.map((r) => [
        r.projeto,
        r.total,
        r.concluidas,
        r.abertas,
        t(r.tempo_medio_min),
        p(r.pct_prazo),
      ]),
    });
  }
  if (d.por_dia && d.por_dia.length > 0) {
    secoes.push({
      titulo: "Por dia",
      colunas: ["Dia", "Criados", "Concluídos"],
      direita: [1, 2],
      linhas: d.por_dia.map((r) => [fmtDataIso(r.dia), r.criadas, r.concluidas]),
    });
  }
  return {
    titulo: "Relatório de manutenção — indicadores",
    subtitulo: `Período: ${fmtDataIso(op.inicio)} a ${fmtDataIso(op.fim)} (chamados criados no período)`,
    filtros: op.filtros,
    resumo,
    secoes,
  };
}

function fmtMin(min: number | null): string {
  if (min == null) return "—";
  if (min < 60) return `${min}min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export function MetricasDashboard({
  ambiente,
  colaboradores,
  setores,
  propriedades,
  locais,
  projetos,
}: {
  ambiente: AmbienteEquipe;
  colaboradores: Opcao[];
  setores: SetorOpcao[];
  propriedades: Opcao[];
  locais: LocalOpcao[];
  projetos: Opcao[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [filtros, setFiltros] = useState<Filtros>(filtrosPadrao);
  const [dados, setDados] = useState<Metricas | null>(null);
  const [anteriores, setAnteriores] = useState<Metricas | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const setoresFiltrados = useMemo(
    () =>
      setores.filter(
        (s) =>
          !filtros.propriedadeId ||
          s.propriedade_id === null ||
          s.propriedade_id === filtros.propriedadeId,
      ),
    [setores, filtros.propriedadeId],
  );

  const locaisFiltrados = useMemo(
    () =>
      locais.filter(
        (l) => !filtros.propriedadeId || l.propriedade_id === filtros.propriedadeId,
      ),
    [locais, filtros.propriedadeId],
  );

  const filtrosAtivos = useMemo(() => {
    const tags: string[] = [];
    if (filtros.colaboradorId) {
      tags.push(
        `Colaborador: ${colaboradores.find((c) => c.id === filtros.colaboradorId)?.nome ?? "?"}`,
      );
    }
    if (ambiente !== "ti" && filtros.setorId) {
      tags.push(`Setor: ${setores.find((s) => s.id === filtros.setorId)?.nome ?? "?"}`);
    }
    if (filtros.propriedadeId) {
      tags.push(
        `Local: ${propriedades.find((p) => p.id === filtros.propriedadeId)?.nome ?? "?"}`,
      );
    }
    if (ambiente !== "ti" && filtros.localId) {
      tags.push(`Sublocal: ${locais.find((l) => l.id === filtros.localId)?.nome ?? "?"}`);
    }
    if (filtros.prioridade) {
      tags.push(`Prioridade: ${PRIO_LABEL[filtros.prioridade]}`);
    }
    if (ambiente !== "ti" && filtros.tipo === "rotina") {
      tags.push("Somente chamados de rotina");
    }
    if (ambiente !== "ti" && filtros.tipo === "projeto" && !filtros.projetoId) {
      tags.push("Somente projetos");
    }
    if (ambiente !== "ti" && filtros.projetoId) {
      tags.push(
        `Projeto: ${projetos.find((p) => p.id === filtros.projetoId)?.nome ?? "?"}`,
      );
    }
    if (filtros.status) {
      tags.push(`Status: ${STATUS_FILTRO_LABEL[filtros.status] ?? filtros.status}`);
    }
    return tags;
  }, [filtros, colaboradores, setores, propriedades, locais, projetos, ambiente]);

  const periodoInvalido =
    !filtros.inicio || !filtros.fim || filtros.inicio > filtros.fim;

  const carregar = useCallback(async () => {
    if (!filtros.inicio || !filtros.fim || filtros.inicio > filtros.fim) {
      setErro(null);
      setDados(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro(null);
    setAnteriores(null);

    const args: MetricasArgs = intervaloSp(filtros.inicio, filtros.fim);
    if (filtros.colaboradorId) args.p_colaborador_id = filtros.colaboradorId;
    if (ambiente !== "ti" && filtros.setorId) args.p_setor_id = filtros.setorId;
    if (filtros.propriedadeId) args.p_propriedade_id = filtros.propriedadeId;
    if (ambiente !== "ti" && filtros.localId) args.p_local_id = filtros.localId;
    if (filtros.prioridade) args.p_prioridade = filtros.prioridade;
    if (ambiente !== "ti" && filtros.tipo) args.p_tipo = filtros.tipo;
    if (ambiente !== "ti" && filtros.projetoId) args.p_projeto_id = filtros.projetoId;
    const usaFiltroNovo = args.p_tipo != null || args.p_projeto_id != null;
    if (filtros.status === "arquivado") {
      args.p_arquivado = true;
    } else if (filtros.status) {
      args.p_status = filtros.status;
      args.p_arquivado = false;
    }

    const comAmbiente = { ...args, p_ambiente: ambiente };
    let { data, error } = await supabase.rpc("metricas", comAmbiente);
    const filtroIndisponivel =
      error != null &&
      (recursoAmbienteAusente(error.message) ||
        error.message.includes("p_ambiente") ||
        error.message.includes("Could not find"));
    if (filtroIndisponivel && ambiente === "ti") {
      setDados(METRICAS_ZERADAS);
      setCarregando(false);
      return;
    }
    if (filtroIndisponivel) {
      const semAmbiente = await supabase.rpc("metricas", args);
      data = semAmbiente.data;
      error = semAmbiente.error;
    }
    if (error) {
      setErro(
        error.message.includes("Could not find") || error.message.includes("function")
          ? usaFiltroNovo
            ? `Para filtrar rotina e projetos, rode o SQL em ${SQL_PROJETOS} no Supabase.`
            : "Rode o SQL em supabase/migrations/20260813200000_metricas_filtro_status.sql no Supabase."
          : error.message,
      );
      setDados(null);
    } else {
      setDados(data as unknown as Metricas);
      // Mesmo filtro, mesmo tamanho de período, logo antes: serve de comparação.
      const anterior = periodoAnterior(filtros.inicio, filtros.fim);
      const argsAnterior = {
        ...(filtroIndisponivel ? args : comAmbiente),
        ...intervaloSp(anterior.inicio, anterior.fim),
      };
      const prev = await supabase.rpc("metricas", argsAnterior);
      setAnteriores(prev.error ? null : (prev.data as unknown as Metricas));
    }
    setCarregando(false);
  }, [supabase, filtros, ambiente]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    setFiltros((atual) => {
      let mudou = false;
      const next = { ...atual };
      if (ambiente === "ti") {
        if (next.setorId) {
          next.setorId = "";
          mudou = true;
        }
        if (next.localId) {
          next.localId = "";
          mudou = true;
        }
        if (next.tipo) {
          next.tipo = "";
          mudou = true;
        }
        if (next.projetoId) {
          next.projetoId = "";
          mudou = true;
        }
      }
      if (
        atual.colaboradorId &&
        !colaboradores.some((c) => c.id === atual.colaboradorId)
      ) {
        next.colaboradorId = "";
        mudou = true;
      }
      return mudou ? next : atual;
    });
  }, [ambiente, colaboradores]);

  function setFiltro<K extends keyof Filtros>(chave: K, valor: Filtros[K]) {
    setFiltros((atual) => {
      const next = { ...atual, [chave]: valor };
      if (chave === "propriedadeId") {
        next.localId = "";
        next.setorId = "";
      }
      // Escolher um projeto já é olhar só projetos; rotina não tem projeto.
      if (chave === "projetoId" && valor) next.tipo = "projeto";
      if (chave === "tipo" && valor !== "projeto") next.projetoId = "";
      return next;
    });
  }

  const pctSla =
    dados && dados.sla_total > 0
      ? Math.round((dados.sla_cumprido / dados.sla_total) * 100)
      : null;

  const selectCls =
    "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 disabled:bg-slate-100 disabled:text-slate-400";

  const temCamposNovos = dados?.por_tipo != null;
  const pctConclusao = dados ? pct(dados.concluidas, dados.total_criadas) : null;
  const mostrarProjetos = ambiente !== "ti" && filtros.tipo !== "rotina";
  const separaRanking = ambiente !== "ti" && temCamposNovos && !filtros.tipo;
  const periodoComparado = periodoInvalido
    ? { inicio: filtros.inicio, fim: filtros.fim }
    : periodoAnterior(filtros.inicio, filtros.fim);
  const tituloRecorte =
    ambiente === "ti"
      ? null
      : filtros.projetoId
        ? `Projeto: ${projetos.find((p) => p.id === filtros.projetoId)?.nome ?? "?"}`
        : filtros.tipo === "projeto"
          ? "Todos os projetos"
          : filtros.tipo === "rotina"
            ? "Chamados de rotina"
            : null;

  return (
    <main className="mx-auto w-full min-h-0 min-w-0 max-w-5xl flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:py-6">
      <div className="mb-5">
        {ambiente === "manutencao" && <AbasRelatorios ativa="indicadores" />}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-base font-bold text-slate-800">Relatórios</h1>
          {ambiente === "manutencao" && (
            <BotoesExportar
              arquivo={nomeArquivo("relatorio-manutencao", filtros.inicio, filtros.fim)}
              desabilitado={carregando || !dados}
              montar={() =>
                dados
                  ? montarRelatorioIndicadores(dados, {
                      inicio: filtros.inicio,
                      fim: filtros.fim,
                      filtros: filtrosAtivos,
                    })
                  : null
              }
            />
          )}
        </div>
        <GrupoFiltros ativo={filtrosAtivos.length > 0}>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setFiltros(filtrosPadrao())}
              className="text-xs font-medium text-slate-500 hover:text-brand-700"
            >
              Limpar filtros
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-medium text-slate-600">
              De
              <input
                type="date"
                className={`${selectCls} mt-1`}
                value={filtros.inicio}
                onChange={(e) => setFiltro("inicio", e.target.value)}
              />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Até
              <input
                type="date"
                className={`${selectCls} mt-1`}
                value={filtros.fim}
                onChange={(e) => setFiltro("fim", e.target.value)}
              />
            </label>
          </div>
          {periodoInvalido && (
            <p className="text-sm text-red-700">
              {filtros.inicio && filtros.fim
                ? "A data inicial não pode ser depois da final."
                : "Informe as duas datas."}
            </p>
          )}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <select
              className={selectCls}
              value={filtros.propriedadeId}
              onChange={(e) => setFiltro("propriedadeId", e.target.value)}
            >
              <option value="">Todos os locais principais</option>
              {propriedades.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>

            {ambiente !== "ti" && (
              <>
                <select
                  className={selectCls}
                  value={filtros.localId}
                  onChange={(e) => setFiltro("localId", e.target.value)}
                >
                  <option value="">Todos os sublocais</option>
                  {locaisFiltrados.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nome}
                    </option>
                  ))}
                </select>

                <select
                  className={selectCls}
                  value={filtros.setorId}
                  onChange={(e) => setFiltro("setorId", e.target.value)}
                >
                  <option value="">Todos os setores</option>
                  {setoresFiltrados.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </>
            )}

            <select
              className={selectCls}
              value={filtros.colaboradorId}
              onChange={(e) => setFiltro("colaboradorId", e.target.value)}
            >
              <option value="">Todos os colaboradores</option>
              {colaboradores.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>

            <select
              className={selectCls}
              value={filtros.status}
              onChange={(e) =>
                setFiltro("status", e.target.value as Filtros["status"])
              }
            >
              <option value="">Todos os status</option>
              {COLUNAS_STATUS.map((c) => (
                <option key={c.valor} value={c.valor}>
                  {c.rotulo}
                </option>
              ))}
            </select>

            <select
              className={selectCls}
              value={filtros.prioridade}
              onChange={(e) =>
                setFiltro(
                  "prioridade",
                  e.target.value as Filtros["prioridade"],
                )
              }
            >
              <option value="">Todas as prioridades</option>
              <option value="alta">Alta</option>
              <option value="media">Média</option>
              <option value="baixa">Baixa</option>
            </select>

            {ambiente !== "ti" && (
              <>
                <select
                  className={selectCls}
                  value={filtros.tipo}
                  onChange={(e) =>
                    setFiltro("tipo", e.target.value as Filtros["tipo"])
                  }
                >
                  <option value="">Rotina + projetos</option>
                  <option value="rotina">Somente chamados de rotina</option>
                  <option value="projeto">Somente projetos</option>
                </select>

                <select
                  className={selectCls}
                  value={filtros.projetoId}
                  onChange={(e) => setFiltro("projetoId", e.target.value)}
                  disabled={filtros.tipo === "rotina"}
                >
                  <option value="">Todos os projetos</option>
                  {projetos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          {filtrosAtivos.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {filtrosAtivos.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800 ring-1 ring-brand-200"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </GrupoFiltros>
      </div>

      {erro && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {erro}
        </p>
      )}

      {carregando || !dados ? (
        <p className="py-16 text-center text-sm text-slate-400">
          {carregando ? "Carregando métricas…" : "Sem dados para os filtros."}
        </p>
      ) : (
        <div className="grid gap-5">
          {(tituloRecorte || anteriores) && (
            <div className="-mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              {tituloRecorte && (
                <h2 className="text-sm font-semibold text-slate-700">{tituloRecorte}</h2>
              )}
              {anteriores && (
                <p className="text-xs text-slate-400">
                  ▲▼ “antes” = de {fmtDia(periodoComparado.inicio)} a{" "}
                  {fmtDia(periodoComparado.fim)}, o mesmo tanto de dias logo antes.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi
              titulo="Criadas no período"
              valor={dados.total_criadas}
              variacao={
                anteriores && (
                  <Variacao atual={dados.total_criadas} anterior={anteriores.total_criadas} />
                )
              }
            />
            <Kpi
              titulo="Concluídas"
              valor={dados.concluidas}
              cor="text-emerald-600"
              variacao={
                anteriores && (
                  <Variacao
                    atual={dados.concluidas}
                    anterior={anteriores.concluidas}
                    melhorSeMaior
                  />
                )
              }
            />
            <Kpi titulo="Abertas agora" valor={dados.abertas_agora} cor="text-amber-600" />
            <Kpi
              titulo="SLA cumprido"
              valor={pctSla == null ? "—" : `${pctSla}%`}
              cor={pctSla != null && pctSla >= 80 ? "text-emerald-600" : "text-red-600"}
              variacao={
                anteriores && (
                  <Variacao
                    atual={pctSla}
                    anterior={pct(anteriores.sla_cumprido, anteriores.sla_total)}
                    melhorSeMaior
                    formato="pct"
                  />
                )
              }
            />
          </div>

          {temCamposNovos && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Kpi
                titulo="Taxa de conclusão"
                valor={pctConclusao == null ? "—" : `${pctConclusao}%`}
                variacao={
                  anteriores && (
                    <Variacao
                      atual={pctConclusao}
                      anterior={pct(anteriores.concluidas, anteriores.total_criadas)}
                      melhorSeMaior
                      formato="pct"
                    />
                  )
                }
              />
              <Kpi
                titulo="Atrasadas agora"
                valor={dados.atrasadas_agora ?? 0}
                cor={(dados.atrasadas_agora ?? 0) > 0 ? "text-red-600" : "text-slate-800"}
              />
              <Kpi
                titulo="Tempo médio de execução"
                valor={fmtMin(dados.tempo_medio_min)}
                variacao={
                  anteriores && (
                    <Variacao
                      atual={dados.tempo_medio_min}
                      anterior={anteriores.tempo_medio_min}
                      melhorSeMaior={false}
                      formato="tempo"
                    />
                  )
                }
              />
              <Kpi titulo="Canceladas" valor={dados.canceladas} cor="text-slate-500" />
            </div>
          )}

          {ambiente !== "ti" && dados.por_tipo == null && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Rode o SQL em <code className="text-xs">{SQL_PROJETOS}</code> no
              Supabase para ver rotina e projetos separados.
            </p>
          )}

          {/* Comparação só faz sentido olhando os dois juntos. */}
          {ambiente !== "ti" && !filtros.tipo && dados.por_tipo != null && (
            <Painel titulo="Rotina x Projetos">
              <ComparativoTipos itens={dados.por_tipo} />
            </Painel>
          )}

          {mostrarProjetos && !filtros.projetoId && dados.por_projeto != null && (
            <Painel titulo="Por projeto">
              <TabelaProjetos itens={dados.por_projeto} />
            </Painel>
          )}

          {dados.etapas != null && (
            <div className="grid gap-5 md:grid-cols-2">
              <Painel titulo="Onde o tempo vai">
                <Etapas etapas={dados.etapas} />
              </Painel>
              <Painel titulo="Idade do que está em aberto">
                <p className="mb-3 text-xs text-slate-400">
                  Chamados do período ainda sem conclusão, por quanto tempo estão
                  esperando.
                </p>
                {(dados.idade_abertas ?? []).length === 0 ? (
                  <p className="text-sm text-slate-400">Nada em aberto. 👏</p>
                ) : (
                  <BarList
                    itens={(dados.idade_abertas ?? []).map((i) => ({
                      rotulo: i.faixa,
                      valor: i.total,
                    }))}
                  />
                )}
              </Painel>
            </div>
          )}

          {temCamposNovos && (
            <div className="grid gap-5 md:grid-cols-2">
              <Painel titulo="Por status">
                <BarList
                  itens={(dados.por_status ?? []).map((s) => ({
                    rotulo: STATUS_FILTRO_LABEL[s.status] ?? s.status,
                    valor: s.total,
                  }))}
                />
              </Painel>
              <Painel titulo="Criados por dia">
                <DiaChart itens={dados.por_dia ?? []} />
              </Painel>
            </div>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            <Painel titulo="Tempo médio de atendimento">
              <p className="text-3xl font-bold text-slate-800">
                {fmtMin(dados.tempo_medio_min)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Do início do atendimento até a conclusão.
              </p>
              {dados.sla_total > 0 && (
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-slate-500">
                    <span>Dentro do prazo</span>
                    <span>
                      {dados.sla_cumprido}/{dados.sla_total}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${pctSla ?? 0}%` }}
                    />
                  </div>
                </div>
              )}
            </Painel>

            <Painel titulo="Por prioridade">
              <BarList
                itens={dados.por_prioridade.map((p) => ({
                  rotulo: `${PRIO_LABEL[p.prioridade] ?? p.prioridade} · ${fmtMin(p.tempo_medio_min)}`,
                  valor: p.total,
                }))}
              />
            </Painel>

            {/* Volume por setor solicitante — fora da tela por enquanto.
            {ambiente !== "ti" && (
              <Painel titulo="Volume por setor solicitante">
                <BarList
                  itens={dados.por_setor.map((s) => ({
                    rotulo: s.setor,
                    valor: s.total,
                  }))}
                />
              </Painel>
            )}
            */}
          </div>

          <Painel
            titulo={
              ambiente === "ti" ? "Volume pelo local digitado" : "Volume por local"
            }
          >
            {dados.por_sublocal == null ? (
              <p className="text-sm text-amber-800">
                Rode o SQL em{" "}
                <code className="text-xs">
                  supabase/migrations/20261006180000_metricas_ti_sublocal.sql
                </code>{" "}
                no Supabase para listar os locais como a pessoa digitou.
              </p>
            ) : (
              <>
                <p className="mb-3 text-xs text-slate-400">
                  {ambiente === "ti"
                    ? "Agrupa o texto escrito no chamado. Chamado de sistema não entra aqui."
                    : "Agrupa o texto escrito no chamado, sem o cadastro de local (ex.: Cozinha, quarto 204)."}
                </p>
                <BarList itens={volumeLocaisDigitados(dados.por_sublocal)} />
                {ambiente === "ti" && dados.por_sistema != null && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="mb-1 text-xs font-semibold text-slate-600">
                      Por sistema
                    </p>
                    <p className="mb-3 text-xs text-slate-400">
                      Chamados abertos por uma pessoa. Erro do Sentry fica no
                      painel seguinte.
                    </p>
                    <BarList
                      itens={dados.por_sistema.map((s) => ({
                        rotulo: s.sistema,
                        valor: s.total,
                      }))}
                    />
                  </div>
                )}
              </>
            )}
          </Painel>

          {ambiente === "ti" && (
            <Painel titulo="Erros do Sentry">
              {dados.por_erro_sentry == null ? (
                <p className="text-sm text-amber-800">
                  Rode o SQL em{" "}
                  <code className="text-xs">
                    supabase/migrations/20261014170000_metricas_erros_sentry.sql
                  </code>{" "}
                  no Supabase para separar os erros automáticos por sistema.
                </p>
              ) : (
                <>
                  <p className="mb-3 text-xs text-slate-400">
                    {dados.ocorrencias_sentry ?? 0}{" "}
                    {(dados.ocorrencias_sentry ?? 0) === 1
                      ? "ocorrência"
                      : "ocorrências"}{" "}
                    em {dados.erros_sentry ?? 0}{" "}
                    {(dados.erros_sentry ?? 0) === 1 ? "chamado" : "chamados"}{" "}
                    abertos no período. A barra é a quantidade de erros de cada
                    sistema.
                  </p>
                  <BarList itens={volumeErrosSentry(dados.por_erro_sentry)} />
                </>
              )}
            </Painel>
          )}

          <Painel titulo="Ranking de colaboradores">
            {dados.ranking.length === 0 ? (
              <p className="text-sm text-slate-400">Sem conclusões no período.</p>
            ) : (
              <>
                <div className="grid gap-2 sm:hidden">
                  {dados.ranking.map((r) => (
                    <div
                      key={r.nome}
                      className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 last:pb-0"
                    >
                      <span className="min-w-0 truncate text-sm font-medium text-slate-700">
                        {r.nome}
                      </span>
                      <span className="shrink-0 text-xs text-slate-500">
                        {r.total}
                        {separaRanking && ` (${r.rotina ?? 0}R/${r.projetos ?? 0}P)`} ·{" "}
                        {fmtMin(r.tempo_medio_min)} ·{" "}
                        {r.pct_prazo == null ? "—" : `${r.pct_prazo}%`}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-400">
                        <th className="pb-2 font-medium">Colaborador</th>
                        <th className="pb-2 text-right font-medium">Concluídas</th>
                        {separaRanking && (
                          <>
                            <th className="pb-2 text-right font-medium">Rotina</th>
                            <th className="pb-2 text-right font-medium">Projetos</th>
                          </>
                        )}
                        <th className="pb-2 text-right font-medium">Tempo médio</th>
                        <th className="pb-2 text-right font-medium">No prazo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dados.ranking.map((r) => (
                        <tr key={r.nome} className="border-t border-slate-100">
                          <td className="py-2 font-medium text-slate-700">{r.nome}</td>
                          <td className="py-2 text-right">{r.total}</td>
                          {separaRanking && (
                            <>
                              <td className="py-2 text-right">{r.rotina ?? 0}</td>
                              <td className="py-2 text-right">{r.projetos ?? 0}</td>
                            </>
                          )}
                          <td className="py-2 text-right">{fmtMin(r.tempo_medio_min)}</td>
                          <td className="py-2 text-right">
                            {r.pct_prazo == null ? "—" : `${r.pct_prazo}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Painel>

          {ambiente === "ti" ? (
            <>
              <Painel titulo="Horários de pico (abertura)">
                <HourChartTi itens={dados.por_hora} />
              </Painel>
              <Painel titulo="Dias de pico (abertura)">
                <BarList
                  itens={[0, 1, 2, 3, 4, 5, 6].map((d) => ({
                    rotulo: DOW[d],
                    valor:
                      dados.por_dia_semana.find((x) => x.dow === d)?.total ?? 0,
                  }))}
                />
              </Painel>
            </>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              <Painel titulo="Horários de pico (abertura)">
                <HourChart itens={dados.por_hora} />
              </Painel>
              <Painel titulo="Dias de pico (abertura)">
                <BarList
                  itens={[0, 1, 2, 3, 4, 5, 6].map((d) => ({
                    rotulo: DOW[d],
                    valor:
                      dados.por_dia_semana.find((x) => x.dow === d)?.total ?? 0,
                  }))}
                />
              </Painel>
            </div>
          )}
        </div>
      )}
    </main>
  );
}

const TIPO_INFO: Record<TipoResumo["tipo"], { rotulo: string; barra: string; texto: string }> = {
  rotina: { rotulo: "Chamados de rotina", barra: "bg-brand-500", texto: "text-brand-700" },
  projeto: { rotulo: "Projetos", barra: "bg-indigo-500", texto: "text-indigo-700" },
};

function ComparativoTipos({ itens }: { itens: TipoResumo[] }) {
  const total = itens.reduce((soma, i) => soma + i.total, 0);
  if (total === 0) return <p className="text-sm text-slate-400">Sem dados no período.</p>;
  const tipos: TipoResumo["tipo"][] = ["rotina", "projeto"];
  const linhas = tipos.map(
    (tipo) =>
      itens.find((i) => i.tipo === tipo) ?? {
        tipo,
        total: 0,
        concluidas: 0,
        abertas: 0,
        canceladas: 0,
        tempo_medio_min: null,
        sla_total: 0,
        sla_cumprido: 0,
      },
  );

  return (
    <div className="grid gap-4">
      <div>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
          {linhas.map((l) =>
            l.total > 0 ? (
              <div
                key={l.tipo}
                className={TIPO_INFO[l.tipo].barra}
                style={{ width: `${(l.total / total) * 100}%` }}
                title={`${TIPO_INFO[l.tipo].rotulo}: ${l.total}`}
              />
            ) : null,
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          {linhas.map((l) => (
            <span key={l.tipo} className="flex items-center gap-1.5">
              <span className={`inline-block h-2 w-2 rounded-full ${TIPO_INFO[l.tipo].barra}`} />
              {TIPO_INFO[l.tipo].rotulo}: {l.total} ({pct(l.total, total) ?? 0}%)
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {linhas.map((l) => {
          const sla = pct(l.sla_cumprido, l.sla_total);
          const conclusao = pct(l.concluidas, l.total);
          return (
            <div key={l.tipo} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
              <p className={`mb-2 text-sm font-semibold ${TIPO_INFO[l.tipo].texto}`}>
                {TIPO_INFO[l.tipo].rotulo}
              </p>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <Dado rotulo="Criados" valor={l.total} />
                <Dado rotulo="Concluídos" valor={l.concluidas} />
                <Dado rotulo="Em aberto" valor={l.abertas} />
                <Dado rotulo="Cancelados" valor={l.canceladas} />
                <Dado
                  rotulo="Taxa de conclusão"
                  valor={conclusao == null ? "—" : `${conclusao}%`}
                />
                <Dado rotulo="Tempo médio" valor={fmtMin(l.tempo_medio_min)} />
                <Dado
                  rotulo="No prazo"
                  valor={sla == null ? "—" : `${sla}% (${l.sla_cumprido}/${l.sla_total})`}
                />
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: number | string }) {
  return (
    <div className="min-w-0">
      <dt className="text-slate-500">{rotulo}</dt>
      <dd className="font-semibold tabular-nums text-slate-800">{valor}</dd>
    </div>
  );
}

function TabelaProjetos({ itens }: { itens: ProjetoResumo[] }) {
  if (itens.length === 0) {
    return <p className="text-sm text-slate-400">Nenhum chamado de projeto no período.</p>;
  }
  return (
    <>
      <div className="grid gap-2 sm:hidden">
        {itens.map((p) => (
          <div
            key={p.projeto}
            className="border-b border-slate-100 pb-2 last:border-0 last:pb-0"
          >
            <p className="truncate text-sm font-medium text-slate-700">{p.projeto}</p>
            <p className="text-xs text-slate-500">
              {p.total} criados · {p.concluidas} concluídos · {p.abertas} em aberto ·{" "}
              {fmtMin(p.tempo_medio_min)} ·{" "}
              {p.pct_prazo == null ? "—" : `${p.pct_prazo}% no prazo`}
            </p>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="pb-2 font-medium">Projeto</th>
              <th className="pb-2 text-right font-medium">Criados</th>
              <th className="pb-2 text-right font-medium">Concluídos</th>
              <th className="pb-2 text-right font-medium">Em aberto</th>
              <th className="pb-2 text-right font-medium">Progresso</th>
              <th className="pb-2 text-right font-medium">Tempo médio</th>
              <th className="pb-2 text-right font-medium">No prazo</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((p) => {
              const progresso = pct(p.concluidas, p.total) ?? 0;
              return (
                <tr key={p.projeto} className="border-t border-slate-100">
                  <td className="py-2 font-medium text-slate-700">{p.projeto}</td>
                  <td className="py-2 text-right tabular-nums">{p.total}</td>
                  <td className="py-2 text-right tabular-nums">{p.concluidas}</td>
                  <td className="py-2 text-right tabular-nums">{p.abertas}</td>
                  <td className="py-2 pl-3">
                    <div className="ml-auto flex w-24 items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${progresso}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-xs tabular-nums text-slate-500">
                        {progresso}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2 text-right">{fmtMin(p.tempo_medio_min)}</td>
                  <td className="py-2 text-right">
                    {p.pct_prazo == null ? "—" : `${p.pct_prazo}%`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DiaChart({
  itens,
}: {
  itens: { dia: string; criadas: number; concluidas: number }[];
}) {
  if (itens.length === 0) {
    return <p className="text-sm text-slate-400">Sem dados no período.</p>;
  }
  const max = Math.max(1, ...itens.map((i) => i.criadas));
  const passoRotulo = Math.max(1, Math.ceil(itens.length / 6));
  return (
    <div>
      <div className="flex h-36 items-stretch gap-px">
        {itens.map((i) => (
          <div
            key={i.dia}
            className="relative flex min-w-0 flex-1 flex-col justify-end"
            title={`${fmtDia(i.dia)}: ${i.criadas} criados, ${i.concluidas} já concluídos`}
          >
            <div
              className="relative w-full overflow-hidden rounded-t bg-brand-200"
              style={{ height: `${(i.criadas / max) * 100}%`, minHeight: "4px" }}
            >
              <div
                className="absolute inset-x-0 bottom-0 bg-brand-600"
                style={{ height: `${i.criadas ? (i.concluidas / i.criadas) * 100 : 0}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex">
        {itens.map((i, idx) => (
          <span
            key={i.dia}
            className={`min-w-0 flex-1 text-center text-[9px] ${
              idx % passoRotulo === 0 ? "text-slate-400" : "text-transparent"
            }`}
          >
            {fmtDia(i.dia)}
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm bg-brand-200" /> Criados
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm bg-brand-600" /> Desses, já concluídos
        </span>
      </div>
    </div>
  );
}

function Kpi({
  titulo,
  valor,
  cor = "text-slate-800",
  variacao,
}: {
  titulo: string;
  valor: number | string;
  cor?: string;
  variacao?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <p className="text-xs text-slate-500">{titulo}</p>
      <p className={`mt-1 text-2xl font-bold ${cor}`}>{valor}</p>
      {variacao}
    </div>
  );
}

/**
 * Comparação com o período anterior, em palavras:
 *   número → "▲ 12% a mais · antes: 40"
 *   %      → "▼ caiu · antes: 71%"
 *   tempo  → "▲ mais lento · antes: 10h 44min"
 * melhorSeMaior: true = subir é bom (verde), false = descer é bom,
 * undefined = neutro (cinza).
 */
function Variacao({
  atual,
  anterior,
  melhorSeMaior,
  formato = "numero",
}: {
  atual: number | null;
  anterior: number | null;
  melhorSeMaior?: boolean;
  formato?: "numero" | "pct" | "tempo";
}) {
  if (atual == null || anterior == null) {
    return (
      <p className="mt-1 text-[11px] text-slate-400">
        sem dado no período anterior
      </p>
    );
  }
  const valorAntes =
    formato === "pct" ? `${anterior}%` : formato === "tempo" ? fmtMin(anterior) : anterior;
  const diff = atual - anterior;
  if (diff === 0) {
    return (
      <p className="mt-1 text-[11px] text-slate-400">igual ao período anterior</p>
    );
  }
  const subiu = diff > 0;
  const cor =
    melhorSeMaior == null
      ? "text-slate-500"
      : subiu === melhorSeMaior
        ? "text-emerald-600"
        : "text-red-600";
  let texto: string;
  if (formato === "tempo") {
    texto = subiu ? "mais lento" : "mais rápido";
  } else if (formato === "pct") {
    texto = subiu ? "subiu" : "caiu";
  } else if (anterior === 0) {
    texto = `${diff} a mais`;
  } else {
    const p = Math.abs(Math.round((diff / anterior) * 100));
    texto = `${p}% a ${subiu ? "mais" : "menos"}`;
  }
  return (
    <p
      className={`mt-1 text-[11px] font-medium ${cor}`}
      title="Comparado com o período de mesmo tamanho logo antes"
    >
      {subiu ? "▲" : "▼"} {texto}
      <span className="font-normal text-slate-400"> · antes: {valorAntes}</span>
    </p>
  );
}

function Etapas({
  etapas,
}: {
  etapas: NonNullable<Metricas["etapas"]>;
}) {
  const partes = [
    { rotulo: "Esperando alguém pegar", min: etapas.ate_pegar_min, cor: "bg-amber-400" },
    { rotulo: "Pegou até começar", min: etapas.ate_comecar_min, cor: "bg-sky-400" },
    { rotulo: "Execução", min: etapas.execucao_min, cor: "bg-emerald-500" },
  ];
  const soma = partes.reduce((s, p) => s + (p.min ?? 0), 0);
  if (soma === 0) {
    return <p className="text-sm text-slate-400">Sem conclusões no período.</p>;
  }
  return (
    <div>
      <p className="text-3xl font-bold text-slate-800">{fmtMin(etapas.total_min)}</p>
      <p className="mt-1 text-xs text-slate-400">
        Em média, da abertura do chamado até a conclusão.
      </p>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
        {partes.map((p) =>
          p.min ? (
            <div
              key={p.rotulo}
              className={p.cor}
              style={{ width: `${(p.min / soma) * 100}%` }}
              title={`${p.rotulo}: ${fmtMin(p.min)}`}
            />
          ) : null,
        )}
      </div>
      <dl className="mt-3 grid gap-1.5 text-xs">
        {partes.map((p) => (
          <div key={p.rotulo} className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-1.5 text-slate-600">
              <span className={`inline-block h-2 w-2 rounded-full ${p.cor}`} />
              {p.rotulo}
            </dt>
            <dd className="font-semibold tabular-nums text-slate-800">{fmtMin(p.min)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Painel({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-600">{titulo}</h2>
      {children}
    </section>
  );
}

function BarList({
  itens,
}: {
  itens: { rotulo: string; valor: number }[];
}) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  if (itens.length === 0)
    return <p className="text-sm text-slate-400">Sem dados no período.</p>;
  return (
    <div className="grid gap-3">
      {itens.map((i, idx) => (
        <div key={idx} className="min-w-0">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words text-xs leading-snug text-slate-600">
              {i.rotulo}
            </span>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-500">
              {i.valor}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-brand-500"
              style={{ width: `${(i.valor / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function HourChart({ itens }: { itens: { hora: number; total: number }[] }) {
  const mapa = new Map(itens.map((i) => [i.hora, i.total]));
  const max = Math.max(1, ...itens.map((i) => i.total));
  return (
    <div>
      <div className="flex h-36 items-stretch gap-px">
        {Array.from({ length: 24 }, (_, h) => {
          const v = mapa.get(h) ?? 0;
          return (
            <div
              key={h}
              className="flex min-w-0 flex-1 flex-col justify-end"
              title={`${h}h: ${v}`}
            >
              <div
                className="w-full rounded-t bg-brand-500"
                style={{
                  height: v > 0 ? `${(v / max) * 100}%` : "2px",
                  minHeight: v > 0 ? "4px" : "2px",
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex">
        {Array.from({ length: 24 }, (_, h) => (
          <span
            key={h}
            className={`min-w-0 flex-1 text-center text-[9px] ${
              h % 6 === 0 ? "text-slate-400" : "text-transparent"
            }`}
          >
            {h}h
          </span>
        ))}
      </div>
    </div>
  );
}

function HourChartTi({ itens }: { itens: { hora: number; total: number }[] }) {
  const dia = horasDoDia(itens);
  const max = Math.max(1, ...dia.map((i) => i.total));
  const pico = picoHorario(dia);
  const comVolume = dia.filter((item) => item.total > 0);
  const largura = 720;
  const altura = 200;
  const topo = 22;
  const base = 28;
  const faixa = altura - topo - base;
  const barra = largura / 24;

  return (
    <div>
      {pico ? (
        <p className="mb-3 text-sm text-slate-600">
          Pico às{" "}
          <span className="font-bold text-slate-900">
            {String(pico.hora).padStart(2, "0")}h
          </span>
          {" · "}
          <span className="font-bold text-brand-700">{pico.total}</span>{" "}
          chamado{pico.total === 1 ? "" : "s"}
        </p>
      ) : (
        <p className="mb-3 text-sm text-slate-400">Sem aberturas no período.</p>
      )}
      <div className="md:hidden">
        {comVolume.length > 0 && (
          <BarList
            itens={comVolume.map((item) => ({
              rotulo: `${String(item.hora).padStart(2, "0")}h`,
              valor: item.total,
            }))}
          />
        )}
      </div>
      <div className="hidden md:block">
        <svg
          viewBox={`0 0 ${largura} ${altura}`}
          className="h-auto w-full"
          role="img"
          aria-label="Chamados abertos por hora do dia"
        >
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <line
              key={p}
              x1={0}
              x2={largura}
              y1={topo + faixa * (1 - p)}
              y2={topo + faixa * (1 - p)}
              className="stroke-slate-100"
              strokeWidth={1}
            />
          ))}
          {dia.map((item) => {
            const h =
              item.total > 0 ? Math.max(8, (item.total / max) * faixa) : 3;
            const x = item.hora * barra + 3;
            const y = topo + faixa - h;
            const ehPico =
              pico != null && item.hora === pico.hora && item.total > 0;
            return (
              <g key={item.hora}>
                <title>
                  {item.hora}h: {item.total}
                </title>
                <rect
                  x={x}
                  y={y}
                  width={barra - 6}
                  height={h}
                  rx={5}
                  className={
                    ehPico
                      ? "fill-brand-700"
                      : item.total > 0
                        ? "fill-brand-500"
                        : "fill-slate-100"
                  }
                />
                {item.total > 0 && (
                  <text
                    x={item.hora * barra + barra / 2}
                    y={y - 5}
                    textAnchor="middle"
                    className={ehPico ? "fill-brand-800" : "fill-slate-700"}
                    fontSize={11}
                    fontWeight={700}
                  >
                    {item.total}
                  </text>
                )}
                {item.hora % 3 === 0 && (
                  <text
                    x={item.hora * barra + barra / 2}
                    y={altura - 8}
                    textAnchor="middle"
                    className="fill-slate-500"
                    fontSize={10}
                  >
                    {item.hora}h
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
