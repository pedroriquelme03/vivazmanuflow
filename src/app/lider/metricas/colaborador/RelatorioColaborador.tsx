"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { BotoesExportar } from "@/components/BotoesExportar";
import { fmtDataIso, fmtDuracao, nomeArquivo } from "@/lib/relatorio-exportar";
import {
  COLUNAS_ATIVIDADES,
  labelOrdem,
  linhaAtividade,
  montarRelatorioColaborador,
  ORDEM_PADRAO,
  ORDENS_ATIVIDADES,
  ordenarAtividades,
  resumoPorColaborador,
  type AtividadeColaborador,
  type ModoAtividades,
  type OrdemAtividades,
} from "@/lib/relatorio-colaborador";

type Opcao = { id: string; nome: string };

const SELECT = `
  id, titulo, status, prioridade, criado_em, atribuido_em, iniciado_em,
  concluido_em, sublocal, motivo_nao_conclusao, colaborador_id,
  colaborador:usuarios!demandas_colaborador_id_fkey(nome),
  local:locais(nome, setor:setores(nome)),
  propriedade:propriedades(nome),
  projeto:projetos(nome)
`;

const PAGINA = 1000;

function hojeSp() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function inicioDoMes(dia: string) {
  return `${dia.slice(0, 8)}01`;
}

export function RelatorioColaborador({
  colaboradores,
  propriedades,
}: {
  colaboradores: Opcao[];
  propriedades: Opcao[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const hoje = hojeSp();
  const [inicio, setInicio] = useState(inicioDoMes(hoje));
  const [fim, setFim] = useState(hoje);
  const [colaboradorId, setColaboradorId] = useState("");
  const [propriedadeId, setPropriedadeId] = useState("");
  const [modo, setModo] = useState<ModoAtividades>("concluidas");
  const [ordem, setOrdem] = useState<OrdemAtividades>(ORDEM_PADRAO);
  const [itens, setItens] = useState<AtividadeColaborador[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const periodoInvalido = !inicio || !fim || inicio > fim;

  const carregar = useCallback(async () => {
    if (!inicio || !fim || inicio > fim) {
      setItens([]);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro(null);
    const de = new Date(`${inicio}T00:00:00-03:00`).toISOString();
    const ate = new Date(`${fim}T23:59:59.999-03:00`).toISOString();
    const campoData = modo === "concluidas" ? "concluido_em" : "atribuido_em";
    const todos: AtividadeColaborador[] = [];
    for (let i = 0; ; i += PAGINA) {
      let q = supabase
        .from("demandas")
        .select(SELECT)
        .eq("ambiente", "manutencao")
        .not("colaborador_id", "is", null)
        .gte(campoData, de)
        .lte(campoData, ate);
      if (modo === "concluidas") q = q.eq("status", "concluida");
      if (colaboradorId) q = q.eq("colaborador_id", colaboradorId);
      if (propriedadeId) q = q.eq("propriedade_id", propriedadeId);
      const { data, error } = await q
        .order(campoData, { ascending: true })
        .order("id", { ascending: true })
        .range(i, i + PAGINA - 1);
      if (error) {
        setErro(error.message);
        setItens([]);
        setCarregando(false);
        return;
      }
      todos.push(...((data ?? []) as unknown as AtividadeColaborador[]));
      if (!data || data.length < PAGINA) break;
    }
    setItens(todos);
    setCarregando(false);
  }, [supabase, inicio, fim, modo, colaboradorId, propriedadeId]);

  // Pequena espera: enquanto digita a data, não busca a cada tecla.
  useEffect(() => {
    const t = setTimeout(carregar, 250);
    return () => clearTimeout(t);
  }, [carregar]);

  const filtrosTexto = useMemo(() => {
    const t: string[] = [];
    if (colaboradorId) {
      t.push(`Colaborador: ${colaboradores.find((c) => c.id === colaboradorId)?.nome ?? "?"}`);
    }
    if (propriedadeId) {
      t.push(`Local: ${propriedades.find((p) => p.id === propriedadeId)?.nome ?? "?"}`);
    }
    t.push(`Ordenado por: ${labelOrdem(ordem)}`);
    return t;
  }, [colaboradorId, propriedadeId, ordem, colaboradores, propriedades]);

  const resumo = useMemo(() => resumoPorColaborador(itens), [itens]);

  const nomeColab = colaboradorId
    ? (colaboradores.find((c) => c.id === colaboradorId)?.nome ?? "colaborador")
    : "todos";

  const selectCls =
    "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-800">Atividades por colaborador</h1>
          <p className="text-xs text-slate-500">
            O que cada um fez no período: atividade, local, data e tempo.
          </p>
        </div>
        <BotoesExportar
          arquivo={nomeArquivo("atividades", nomeColab, inicio, fim)}
          desabilitado={carregando || periodoInvalido}
          montar={() =>
            itens.length === 0
              ? null
              : montarRelatorioColaborador(itens, {
                  inicio,
                  fim,
                  modo,
                  ordem,
                  filtros: filtrosTexto,
                })
          }
        />
      </div>

      <div className="mb-5 grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs font-medium text-slate-600">
          De
          <input
            type="date"
            className={`${selectCls} mt-1`}
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Até
          <input
            type="date"
            className={`${selectCls} mt-1`}
            value={fim}
            onChange={(e) => setFim(e.target.value)}
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Colaborador
          <select
            className={`${selectCls} mt-1`}
            value={colaboradorId}
            onChange={(e) => setColaboradorId(e.target.value)}
          >
            <option value="">Todos</option>
            {colaboradores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Local principal
          <select
            className={`${selectCls} mt-1`}
            value={propriedadeId}
            onChange={(e) => setPropriedadeId(e.target.value)}
          >
            <option value="">Todos</option>
            {propriedades.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Mostrar
          <select
            className={`${selectCls} mt-1`}
            value={modo}
            onChange={(e) => setModo(e.target.value as ModoAtividades)}
          >
            <option value="concluidas">Concluídas no período</option>
            <option value="recebidas">Recebidas no período (qualquer status)</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Ordenar por
          <select
            className={`${selectCls} mt-1`}
            value={ordem}
            onChange={(e) => setOrdem(e.target.value as OrdemAtividades)}
          >
            {ORDENS_ATIVIDADES.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {periodoInvalido && (
          <p className="text-sm text-red-700 sm:col-span-2 lg:col-span-3">
            {inicio && fim ? "A data inicial não pode ser depois da final." : "Informe as duas datas."}
          </p>
        )}
      </div>

      {erro && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>
      )}

      {carregando ? (
        <p className="py-16 text-center text-sm text-slate-400">Carregando atividades…</p>
      ) : itens.length === 0 ? (
        <p className="py-16 text-center text-sm text-slate-400">
          Nenhuma atividade de {fmtDataIso(inicio || hoje)} a {fmtDataIso(fim || hoje)}.
        </p>
      ) : (
        <div className="grid gap-6">
          {resumo.length > 1 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-slate-700">Resumo por colaborador</h2>
              <Tabela
                colunas={["Colaborador", "Atividades", "Concluídas", "Tempo trabalhado", "Tempo médio"]}
                direita={[1, 2, 3, 4]}
                linhas={resumo.map((r) => [
                  r.nome,
                  r.total,
                  r.concluidas,
                  fmtDuracao(r.tempoTotalMin),
                  fmtDuracao(r.tempoMedioMin),
                ])}
              />
            </section>
          )}

          {resumo.map((r) => {
            const lista = ordenarAtividades(
              itens.filter((a) => (a.colaborador_id ?? "—") === r.colaboradorId),
              ordem,
            );
            return (
              <section key={r.colaboradorId}>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-700">{r.nome}</h2>
                  <p className="text-xs text-slate-500">
                    {r.total} atividade(s) · {r.concluidas} concluída(s) · tempo trabalhado{" "}
                    {fmtDuracao(r.tempoTotalMin) || "0min"}
                    {r.tempoMedioMin != null && ` · média ${fmtDuracao(r.tempoMedioMin)}`}
                  </p>
                </div>
                <Tabela
                  colunas={COLUNAS_ATIVIDADES}
                  direita={[0, 9, 10]}
                  linhas={lista.map((a, i) => linhaAtividade(a, i + 1))}
                />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Tabela simples, sem cores, igual ao que sai no PDF. */
function Tabela({
  colunas,
  linhas,
  direita = [],
}: {
  colunas: string[];
  linhas: (string | number)[][];
  direita?: number[];
}) {
  const dir = new Set(direita);
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100">
            {colunas.map((c, i) => (
              <th
                key={c}
                className={`border-b border-slate-300 px-2 py-1.5 font-semibold text-slate-700 ${
                  dir.has(i) ? "text-right" : "text-left"
                } whitespace-nowrap`}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, j) => (
            <tr key={j} className="border-b border-slate-200 last:border-0">
              {l.map((c, i) => (
                <td
                  key={i}
                  className={`px-2 py-1.5 align-top text-slate-700 ${
                    dir.has(i) ? "whitespace-nowrap text-right" : ""
                  }`}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
