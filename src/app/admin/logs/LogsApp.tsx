"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Tables } from "@/lib/database.types";
import {
  ROTULO_TIPO,
  duracaoSessao,
  formatarDuracao,
  nomeDaTela,
  resumoPorPessoa,
  sessaoOnline,
} from "@/lib/atividade";

type Sessao = Tables<"sessoes_uso">;
type Log = Tables<"atividade_log">;
type Aba = "pessoas" | "acessos" | "historico";
type FiltroTipo = "acoes" | "entradas" | "telas" | "tudo";

const FUSO = "America/Sao_Paulo";
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
const fmtDia = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
const fmtDiaSemana = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long" });

function dataHora(iso: string) {
  return `${fmtDia.format(new Date(iso))} às ${fmtHora.format(new Date(iso))}`;
}

function rotuloDia(iso: string, agora: number) {
  const dia = fmtDia.format(new Date(iso));
  if (dia === fmtDia.format(new Date(agora))) return "Hoje";
  if (dia === fmtDia.format(new Date(agora - 86_400_000))) return "Ontem";
  return `${dia} · ${fmtDiaSemana.format(new Date(iso))}`;
}

function haQuanto(iso: string, agora: number) {
  const min = Math.floor((agora - Date.parse(iso)) / 60_000);
  if (min < 2) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

const COR_TIPO: Record<string, string> = {
  acesso: "bg-emerald-100 text-emerald-700",
  login: "bg-emerald-100 text-emerald-700",
  logout: "bg-slate-200 text-slate-600",
  pagina: "bg-sky-100 text-sky-700",
  acao: "bg-amber-100 text-amber-800",
};

const TIPOS_DO_FILTRO: Record<FiltroTipo, string[] | null> = {
  acoes: ["acao"],
  entradas: ["acesso", "login", "logout"],
  telas: ["pagina"],
  tudo: null,
};

const POR_PAGINA = 200;

export function LogsApp({
  dias,
  de,
  ate,
  periodos,
  agora,
  sessoes,
  logs,
  equipe,
  cortado,
  aviso,
}: {
  dias: number | null;
  de: string | null;
  ate: string | null;
  periodos: number[];
  agora: number;
  sessoes: Sessao[];
  logs: Log[];
  equipe: { id: string; nome: string }[];
  cortado: boolean;
  aviso: string | null;
}) {
  const router = useRouter();
  const [aba, setAba] = useState<Aba>("pessoas");
  const [pessoa, setPessoa] = useState("");
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<FiltroTipo>("acoes");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [dataDe, setDataDe] = useState(de ?? "");
  const [dataAte, setDataAte] = useState(ate ?? "");

  const resumo = useMemo(
    () => resumoPorPessoa(sessoes, logs, agora, equipe),
    [sessoes, logs, agora, equipe],
  );
  const pessoas = useMemo(() => {
    const nomes = new Map<string, string>();
    for (const u of equipe) nomes.set(u.id, u.nome);
    for (const s of sessoes) if (!nomes.has(s.usuario_id)) nomes.set(s.usuario_id, s.usuario_nome);
    for (const l of logs) if (l.usuario_id && !nomes.has(l.usuario_id)) nomes.set(l.usuario_id, l.usuario_nome);
    return [...nomes.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [equipe, sessoes, logs]);

  function filtrarDatas() {
    if (!dataDe && !dataAte) return router.push("/admin/logs");
    const q = new URLSearchParams();
    if (dataDe) q.set("de", dataDe);
    if (dataAte) q.set("ate", dataAte);
    router.push(`/admin/logs?${q}`);
  }

  const termo = busca.trim().toLowerCase();
  const sessoesFiltradas = sessoes.filter(
    (s) =>
      (!pessoa || s.usuario_id === pessoa) &&
      (!termo || s.usuario_nome.toLowerCase().includes(termo)),
  );
  const tiposAceitos = TIPOS_DO_FILTRO[tipo];
  const logsFiltrados = logs.filter(
    (l) =>
      (!pessoa || l.usuario_id === pessoa) &&
      (!tiposAceitos || tiposAceitos.includes(l.tipo)) &&
      (!termo ||
        l.usuario_nome.toLowerCase().includes(termo) ||
        l.acao.toLowerCase().includes(termo)),
  );
  const resumoFiltrado = resumo.filter(
    (r) => (!pessoa || r.usuario_id === pessoa) && (!termo || r.nome.toLowerCase().includes(termo)),
  );

  const online = resumo.filter((r) => r.online).length;
  const tempoTotal = resumo.reduce((t, r) => t + r.tempoMs, 0);
  const totalAcoes = logs.filter((l) => l.tipo === "acao").length;

  function verHistoricoDe(id: string) {
    setPessoa(id);
    setBusca("");
    setTipo("tudo");
    setAba("historico");
    setLimite(POR_PAGINA);
  }

  return (
    <div className="mx-auto w-full min-h-0 max-w-5xl flex-1 overflow-y-auto px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Logs de uso</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Quem entrou no sistema, quanto tempo ficou e o que fez. Só o administrador vê esta tela.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Atualizar
        </button>
      </div>

      {aviso && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{aviso}</p>
      )}

      <div className="mt-4 flex flex-wrap gap-1.5">
        {periodos.map((d) => (
          <Link
            key={d}
            href={`/admin/logs?dias=${d}`}
            className={`rounded-full px-3 py-1 text-sm font-medium transition ${
              d === dias ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {d === 1 ? "Últimas 24 h" : `Últimos ${d} dias`}
          </Link>
        ))}
      </div>

      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          filtrarDatas();
        }}
      >
        <label className="grid gap-0.5 text-xs font-medium text-slate-500">
          De
          <input
            type="date"
            value={dataDe}
            onChange={(e) => setDataDe(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800"
          />
        </label>
        <label className="grid gap-0.5 text-xs font-medium text-slate-500">
          Até
          <input
            type="date"
            value={dataAte}
            onChange={(e) => setDataAte(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800"
          />
        </label>
        <button
          type="submit"
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
            dias === null ? "bg-brand-600 text-white hover:bg-brand-700" : "bg-slate-800 text-white hover:bg-slate-900"
          }`}
        >
          Filtrar datas
        </button>
        {dias === null && (
          <Link href="/admin/logs" className="px-1 py-1.5 text-sm text-slate-500 underline hover:text-slate-700">
            Limpar
          </Link>
        )}
      </form>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cartao titulo="Online agora" valor={String(online)} destaque={online > 0} />
        <Cartao
          titulo="Pessoas que entraram"
          valor={String(resumo.filter((r) => r.acessos > 0).length)}
          detalhe={equipe.length ? `de ${equipe.length} na equipe` : undefined}
        />
        <Cartao titulo="Acessos" valor={String(sessoes.length)} />
        <Cartao
          titulo="Tempo de uso (somado)"
          valor={formatarDuracao(tempoTotal)}
          detalhe={`${totalAcoes} ${totalAcoes === 1 ? "ação feita" : "ações feitas"}`}
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg bg-slate-200/70 p-1">
          {(
            [
              ["pessoas", "Por pessoa"],
              ["acessos", "Acessos"],
              ["historico", "Histórico de ações"],
            ] as [Aba, string][]
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => {
                setAba(valor);
                setLimite(POR_PAGINA);
              }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                aba === valor ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <select
          value={pessoa}
          onChange={(e) => setPessoa(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          aria-label="Filtrar por pessoa"
        >
          <option value="">Todas as pessoas</option>
          {pessoas.map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={aba === "historico" ? "Buscar nome ou ação…" : "Buscar nome…"}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-60"
        />
      </div>

      {aba === "pessoas" && (
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Pessoa</th>
                <th className="px-4 py-2.5 font-semibold">Último acesso</th>
                <th className="px-4 py-2.5 font-semibold">Vezes que entrou</th>
                <th className="px-4 py-2.5 font-semibold">Tempo no sistema</th>
                <th className="px-4 py-2.5 font-semibold">Ações</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {resumoFiltrado.map((r) => (
                <tr key={r.usuario_id} className="border-t border-slate-100 first:border-t-0">
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${r.online ? "bg-emerald-500" : "bg-slate-300"}`}
                        title={r.online ? "Online agora" : "Offline"}
                      />
                      {r.nome}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {r.online ? (
                      <span className="font-medium text-emerald-600">Online agora</span>
                    ) : !r.ultimoAcesso ? (
                      <span className="text-slate-400">Não entrou no período</span>
                    ) : (
                      <span title={dataHora(r.ultimoAcesso)}>{haQuanto(r.ultimoAcesso, agora)}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{r.acessos}</td>
                  <td className="px-4 py-2.5 text-slate-600">{formatarDuracao(r.tempoMs)}</td>
                  <td className="px-4 py-2.5 text-slate-600">{r.acoes}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => verHistoricoDe(r.usuario_id)}
                      className="rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                    >
                      Ver o que fez
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {resumoFiltrado.length === 0 && <Vazio />}
        </div>
      )}

      {aba === "acessos" && (
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Pessoa</th>
                <th className="px-4 py-2.5 font-semibold">Entrou</th>
                <th className="px-4 py-2.5 font-semibold">Saiu / último sinal</th>
                <th className="px-4 py-2.5 font-semibold">Tempo</th>
                <th className="px-4 py-2.5 font-semibold">Aparelho</th>
                <th className="px-4 py-2.5 font-semibold">Última tela</th>
              </tr>
            </thead>
            <tbody>
              {sessoesFiltradas.slice(0, limite).map((s) => {
                const on = sessaoOnline(s, agora);
                return (
                  <tr key={s.id} className="border-t border-slate-100 first:border-t-0">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{s.usuario_nome}</td>
                    <td className="px-4 py-2.5 text-slate-600">{dataHora(s.inicio)}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {on ? (
                        <span className="font-medium text-emerald-600">Ainda no sistema</span>
                      ) : (
                        <>
                          {fmtHora.format(new Date(s.fim ?? s.ultimo_sinal))}
                          {s.fim ? " (saiu)" : ""}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{formatarDuracao(duracaoSessao(s))}</td>
                    <td className="px-4 py-2.5 text-slate-500">{s.dispositivo ?? "—"}</td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {s.pagina_atual ? nomeDaTela(s.pagina_atual) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {sessoesFiltradas.length === 0 && <Vazio />}
          <MostrarMais total={sessoesFiltradas.length} limite={limite} onMais={() => setLimite((l) => l + POR_PAGINA)} />
        </div>
      )}

      {aba === "historico" && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                ["acoes", "Ações"],
                ["entradas", "Entradas e saídas"],
                ["telas", "Telas abertas"],
                ["tudo", "Tudo"],
              ] as [FiltroTipo, string][]
            ).map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                onClick={() => {
                  setTipo(valor);
                  setLimite(POR_PAGINA);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  tipo === valor ? "bg-slate-800 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {rotulo}
              </button>
            ))}
          </div>
          <div className="mt-3 rounded-xl border border-slate-200 bg-white">
            <ListaHistorico logs={logsFiltrados.slice(0, limite)} agora={agora} />
            {logsFiltrados.length === 0 && <Vazio />}
            <MostrarMais total={logsFiltrados.length} limite={limite} onMais={() => setLimite((l) => l + POR_PAGINA)} />
          </div>
        </>
      )}

      {cortado && (
        <p className="mt-3 text-xs text-slate-400">
          Mostrando os registros mais recentes. Para ver mais antigos, escolha um período menor ou filtre por pessoa.
        </p>
      )}
    </div>
  );
}

function ListaHistorico({ logs, agora }: { logs: Log[]; agora: number }) {
  const dias = logs.map((l) => rotuloDia(l.criado_em, agora));
  return (
    <ul>
      {logs.map((l, i) => {
        const dia = dias[i];
        const cabecalho = i === 0 || dia !== dias[i - 1];
        return (
          <li key={l.id}>
            {cabecalho && (
              <p className="sticky top-0 border-y border-slate-100 bg-slate-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 first:border-t-0">
                {dia}
              </p>
            )}
            <div className="flex items-start gap-3 px-4 py-2.5 text-sm">
              <span className="w-12 shrink-0 pt-0.5 font-mono text-xs text-slate-400">
                {fmtHora.format(new Date(l.criado_em))}
              </span>
              <span
                className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${COR_TIPO[l.tipo] ?? "bg-slate-100 text-slate-600"}`}
              >
                {ROTULO_TIPO[l.tipo] ?? l.tipo}
              </span>
              <p className="min-w-0 break-words text-slate-700">
                <span className="font-semibold text-slate-900">{l.usuario_nome}</span>{" "}
                {l.acao.charAt(0).toLowerCase() + l.acao.slice(1)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Cartao({
  titulo,
  valor,
  detalhe,
  destaque = false,
}: {
  titulo: string;
  valor: string;
  detalhe?: string;
  destaque?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs font-medium text-slate-500">{titulo}</p>
      <p className={`mt-1 text-2xl font-bold ${destaque ? "text-emerald-600" : "text-slate-900"}`}>{valor}</p>
      {detalhe && <p className="text-xs text-slate-400">{detalhe}</p>}
    </div>
  );
}

function Vazio() {
  return <p className="py-10 text-center text-sm text-slate-400">Nada registrado nesse período.</p>;
}

function MostrarMais({ total, limite, onMais }: { total: number; limite: number; onMais: () => void }) {
  if (total <= limite) return null;
  return (
    <div className="border-t border-slate-100 p-2 text-center">
      <button
        type="button"
        onClick={onMais}
        className="rounded-md px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
      >
        Mostrar mais ({total - limite} restantes)
      </button>
    </div>
  );
}
