"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useConfirmacao } from "@/components/Confirmacao";
import {
  PRIORIDADES,
  PRIORIDADE_INFO,
  STATUS,
  STATUS_INFO,
  TIPOS,
  TIPO_INFO,
  combinaBusca,
  dataCurta,
  normalizarIdeia,
  ordenarIdeias,
  progressoInfo,
  separarTags,
  situacaoPrazo,
  type Ideia,
  type StatusIdeia,
  type TipoIdeia,
} from "@/lib/ideias-ti";

type Visao = "cartoes" | "quadro";
type FiltroStatus = StatusIdeia | "abertas" | "todas";

const inputCls =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-200/60";

const SELECT_IDEIA = "*, criador:usuarios!ti_ideias_criado_por_fkey(nome)";

function hojeIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}

function ideiaVazia(meuNome: string): Ideia {
  return {
    id: "",
    titulo: "",
    subtitulo: null,
    tipo: "novo",
    status: "ideia",
    prioridade: "media",
    quem_pediu: null,
    setor: null,
    responsavel: meuNome,
    problema: null,
    proposta: null,
    beneficios: null,
    informacoes: [],
    topicos: [],
    tags: [],
    esforco: null,
    custo_estimado: null,
    data_inicio: null,
    data_prevista: null,
    fixada: false,
    criado_por_nome: meuNome,
    criado_em: "",
    atualizado_em: "",
  };
}

export function IdeiasApp({
  ideiasIniciais,
  aviso,
  meuNome,
}: {
  ideiasIniciais: Ideia[];
  aviso: string | null;
  meuNome: string;
}) {
  const [ideias, setIdeias] = useState(ideiasIniciais);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroStatus>("abertas");
  const [tipo, setTipo] = useState<TipoIdeia | "todos">("todos");
  const [visao, setVisao] = useState<Visao>("cartoes");
  const [aberta, setAberta] = useState<{ ideia: Ideia; editando: boolean } | null>(null);

  const trocarVisao = setVisao;

  const contagem = useMemo(() => {
    const c = Object.fromEntries(STATUS.map((s) => [s, 0])) as Record<StatusIdeia, number>;
    for (const i of ideias) c[i.status]++;
    return c;
  }, [ideias]);

  const visiveis = useMemo(
    () =>
      ordenarIdeias(
        ideias.filter(
          (i) =>
            (tipo === "todos" || i.tipo === tipo) &&
            (filtro === "todas" ||
              (filtro === "abertas" ? i.status !== "arquivada" : i.status === filtro)) &&
            combinaBusca(i, busca),
        ),
      ),
    [ideias, tipo, filtro, busca],
  );

  const hoje = hojeIso();
  const abertas = ideias.length - contagem.arquivada;

  function aoSalvar(ideia: Ideia) {
    setIdeias((lista) => {
      const existe = lista.some((i) => i.id === ideia.id);
      return existe ? lista.map((i) => (i.id === ideia.id ? ideia : i)) : [ideia, ...lista];
    });
    setAberta({ ideia, editando: false });
  }

  function aoExcluir(id: string) {
    setIdeias((lista) => lista.filter((i) => i.id !== id));
    setAberta(null);
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        {/* Cabeçalho */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-800 via-slate-800 to-indigo-900 px-5 py-6 text-white shadow-lg sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-fuchsia-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 right-32 h-56 w-56 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/50">Laboratório do TI</p>
              <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold sm:text-3xl">
                <span aria-hidden>💡</span> Ideias & Planos
              </h1>
              <p className="mt-1.5 max-w-xl text-sm text-white/70">
                Guarde aqui as ideias, soluções e planos da equipe: quem pediu, o que resolve, o que falta
                saber e quando dá pra fazer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAberta({ ideia: ideiaVazia(meuNome), editando: true })}
              disabled={!!aviso}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-slate-800 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
            >
              <span className="text-lg leading-none">+</span> Nova ideia
            </button>
          </div>

          <div className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Numero rotulo="Abertas" valor={abertas} />
            <Numero rotulo="Em análise" valor={contagem.analise + contagem.planejada} />
            <Numero rotulo="Em andamento" valor={contagem.andamento} />
            <Numero rotulo="Concluídas" valor={contagem.concluida} />
          </div>
        </div>

        {aviso && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {aviso}
          </div>
        )}

        {/* Filtros */}
        <div className="sticky top-0 z-10 -mx-4 mt-5 bg-slate-50/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400">
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="m20 20-3.5-3.5" />
              </svg>
              <input
                className={`${inputCls} pl-10`}
                placeholder="Buscar por título, pessoa, tópico, tag…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <select
                className={`${inputCls} w-auto`}
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoIdeia | "todos")}
                aria-label="Tipo"
              >
                <option value="todos">Todos os tipos</option>
                {TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {TIPO_INFO[t].emoji} {TIPO_INFO[t].rotulo}
                  </option>
                ))}
              </select>
              <div className="flex shrink-0 rounded-xl border border-slate-200 bg-white p-1">
                {(["cartoes", "quadro"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => trocarVisao(v)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                      visao === v ? "bg-slate-800 text-white shadow" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {v === "cartoes" ? "Cartões" : "Quadro"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {visao === "cartoes" && (
            <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
              <Chip ativo={filtro === "abertas"} onClick={() => setFiltro("abertas")} rotulo="Abertas" n={abertas} />
              {STATUS.map((s) => (
                <Chip
                  key={s}
                  ativo={filtro === s}
                  onClick={() => setFiltro(s)}
                  rotulo={STATUS_INFO[s].rotulo}
                  n={contagem[s]}
                  ponto={STATUS_INFO[s].ponto}
                />
              ))}
              <Chip ativo={filtro === "todas"} onClick={() => setFiltro("todas")} rotulo="Todas" n={ideias.length} />
            </div>
          )}
        </div>

        {/* Conteúdo */}
        {ideias.length === 0 && !aviso ? (
          <Vazio onNova={() => setAberta({ ideia: ideiaVazia(meuNome), editando: true })} />
        ) : visao === "cartoes" ? (
          visiveis.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-500">Nada encontrado com esses filtros.</p>
          ) : (
            <div className="mt-2 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visiveis.map((i) => (
                <Cartao key={i.id} ideia={i} hoje={hoje} onAbrir={() => setAberta({ ideia: i, editando: false })} />
              ))}
            </div>
          )
        ) : (
          <Quadro
            ideias={ordenarIdeias(
              ideias.filter((i) => (tipo === "todos" || i.tipo === tipo) && combinaBusca(i, busca)),
            )}
            hoje={hoje}
            onAbrir={(i) => setAberta({ ideia: i, editando: false })}
          />
        )}
      </div>

      {aberta && (
        <Painel
          key={aberta.ideia.id || "nova"}
          inicial={aberta.ideia}
          editandoInicial={aberta.editando}
          hoje={hoje}
          onFechar={() => setAberta(null)}
          onSalvo={aoSalvar}
          onExcluido={aoExcluir}
        />
      )}
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/10 backdrop-blur">
      <p className="text-2xl font-bold tabular-nums">{valor}</p>
      <p className="text-xs text-white/60">{rotulo}</p>
    </div>
  );
}

function Chip({
  ativo,
  onClick,
  rotulo,
  n,
  ponto,
}: {
  ativo: boolean;
  onClick: () => void;
  rotulo: string;
  n: number;
  ponto?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
        ativo ? "bg-slate-800 text-white shadow" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300"
      }`}
    >
      {ponto && <span className={`h-2 w-2 rounded-full ${ponto}`} />}
      {rotulo}
      <span className={`tabular-nums ${ativo ? "text-white/60" : "text-slate-400"}`}>{n}</span>
    </button>
  );
}

function Vazio({ onNova }: { onNova: () => void }) {
  return (
    <div className="mt-6 flex flex-col items-center rounded-3xl border-2 border-dashed border-slate-200 bg-white px-6 py-16 text-center">
      <span className="text-5xl" aria-hidden>
        🌱
      </span>
      <h2 className="mt-4 text-lg font-bold text-slate-800">Nenhuma ideia ainda</h2>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        Toda boa solução começa como um rascunho. Cadastre a primeira e vá completando com o tempo.
      </p>
      <button
        type="button"
        onClick={onNova}
        className="mt-5 rounded-2xl bg-slate-800 px-5 py-3 text-sm font-bold text-white shadow hover:bg-slate-700"
      >
        + Cadastrar ideia
      </button>
    </div>
  );
}

function Prazo({ ideia, hoje }: { ideia: Ideia; hoje: string }) {
  const sit = situacaoPrazo(ideia, hoje);
  if (!sit) return null;
  const cor = sit === "atrasada" ? "text-rose-600" : sit === "ok" ? "text-emerald-600" : "text-slate-500";
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${cor}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path strokeLinecap="round" d="M8 3v4M16 3v4M3 11h18" />
      </svg>
      {sit === "atrasada" ? "Atrasada · " : ""}
      {dataCurta(ideia.data_prevista)}
    </span>
  );
}

function Avatar({ nome, titulo }: { nome: string; titulo: string }) {
  return (
    <span
      title={`${titulo}: ${nome}`}
      className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-[10px] font-bold text-white ring-2 ring-white"
    >
      {iniciais(nome)}
    </span>
  );
}

function Barra({ ideia }: { ideia: Ideia }) {
  const p = progressoInfo(ideia.informacoes);
  if (!p) return null;
  return (
    <div className="mt-3">
      <div className="flex justify-between text-[11px] text-slate-500">
        <span>O que precisamos saber</span>
        <span className="tabular-nums">
          {p.feitos}/{p.total}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${p.pct}%` }} />
      </div>
    </div>
  );
}

function Cartao({ ideia, hoje, onAbrir }: { ideia: Ideia; hoje: string; onAbrir: () => void }) {
  const t = TIPO_INFO[ideia.tipo];
  const s = STATUS_INFO[ideia.status];
  return (
    <button
      type="button"
      onClick={onAbrir}
      className={`group relative flex flex-col overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-slate-300 ${
        ideia.status === "arquivada" ? "opacity-70" : ""
      }`}
    >
      <div className={`h-1.5 w-full bg-gradient-to-r ${t.faixa}`} />
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center gap-1.5">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${t.chip}`}>
            {t.emoji} {t.rotulo}
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.chip}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.ponto}`} />
            {s.rotulo}
          </span>
          {ideia.fixada && (
            <span className="ml-auto text-sm" title="Fixada">
              📌
            </span>
          )}
        </div>

        <h3 className="mt-3 text-base font-bold leading-snug text-slate-800 group-hover:text-slate-900">
          {ideia.titulo}
        </h3>
        {ideia.subtitulo && <p className="mt-0.5 text-sm text-slate-500">{ideia.subtitulo}</p>}
        {ideia.problema && (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">{ideia.problema}</p>
        )}

        {ideia.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {ideia.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                #{tag}
              </span>
            ))}
            {ideia.tags.length > 4 && (
              <span className="text-[11px] text-slate-400">+{ideia.tags.length - 4}</span>
            )}
          </div>
        )}

        <Barra ideia={ideia} />

        <div className="mt-auto flex items-center gap-2 pt-4">
          <div className="flex -space-x-2">
            {ideia.quem_pediu && <Avatar nome={ideia.quem_pediu} titulo="Pediu" />}
            {ideia.responsavel && <Avatar nome={ideia.responsavel} titulo="Responsável" />}
          </div>
          <div className="min-w-0 flex-1 text-xs leading-tight text-slate-500">
            {ideia.quem_pediu && (
              <p className="truncate">
                Pedido por <span className="font-semibold text-slate-700">{ideia.quem_pediu}</span>
              </p>
            )}
            {ideia.setor && <p className="truncate">{ideia.setor}</p>}
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${PRIORIDADE_INFO[ideia.prioridade].chip}`}>
              {PRIORIDADE_INFO[ideia.prioridade].rotulo}
            </span>
            <Prazo ideia={ideia} hoje={hoje} />
          </div>
        </div>
      </div>
    </button>
  );
}

function Quadro({ ideias, hoje, onAbrir }: { ideias: Ideia[]; hoje: string; onAbrir: (i: Ideia) => void }) {
  const colunas = STATUS.filter((s) => s !== "arquivada");
  return (
    <div className="-mx-4 mt-2 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
      {colunas.map((s) => {
        const daColuna = ideias.filter((i) => i.status === s);
        return (
          <div key={s} className="flex w-[80vw] max-w-xs shrink-0 snap-start flex-col rounded-2xl bg-slate-100/80 p-3 sm:w-72">
            <div className="mb-3 flex items-center gap-2 px-1">
              <span className={`h-2.5 w-2.5 rounded-full ${STATUS_INFO[s].ponto}`} />
              <h3 className="text-sm font-bold text-slate-700">{STATUS_INFO[s].rotulo}</h3>
              <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-500">
                {daColuna.length}
              </span>
            </div>
            <div className="flex flex-col gap-2.5">
              {daColuna.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400">
                  Vazio
                </p>
              )}
              {daColuna.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => onAbrir(i)}
                  className="overflow-hidden rounded-xl bg-white text-left shadow-sm ring-1 ring-slate-200 transition hover:shadow-md"
                >
                  <div className={`h-1 bg-gradient-to-r ${TIPO_INFO[i.tipo].faixa}`} />
                  <div className="p-3">
                    <div className="flex items-start gap-2">
                      <span aria-hidden>{TIPO_INFO[i.tipo].emoji}</span>
                      <p className="flex-1 text-sm font-semibold leading-snug text-slate-800">{i.titulo}</p>
                      {i.fixada && <span className="text-xs">📌</span>}
                    </div>
                    {i.subtitulo && <p className="mt-0.5 pl-6 text-xs text-slate-500">{i.subtitulo}</p>}
                    <div className="mt-2 flex items-center gap-2 pl-6">
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ring-1 ${PRIORIDADE_INFO[i.prioridade].chip}`}>
                        {PRIORIDADE_INFO[i.prioridade].rotulo}
                      </span>
                      <Prazo ideia={i} hoje={hoje} />
                      {i.responsavel && (
                        <span className="ml-auto">
                          <Avatar nome={i.responsavel} titulo="Responsável" />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ───────────────────────── Painel lateral (ver / editar) ───────────────────────── */

function Painel({
  inicial,
  editandoInicial,
  hoje,
  onFechar,
  onSalvo,
  onExcluido,
}: {
  inicial: Ideia;
  editandoInicial: boolean;
  hoje: string;
  onFechar: () => void;
  onSalvo: (i: Ideia) => void;
  onExcluido: (id: string) => void;
}) {
  const [editando, setEditando] = useState(editandoInicial);
  const [confirmar, janela] = useConfirmacao();

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape" && !editando) onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.body.style.overflow = anterior;
    };
  }, [editando, onFechar]);

  async function fechar() {
    if (editando && !(await confirmar({ titulo: "Descartar alterações?", confirmar: "Descartar", perigo: true }))) return;
    onFechar();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Ideia">
      <button
        type="button"
        aria-label="Fechar"
        onClick={fechar}
        className="absolute inset-0 cursor-default bg-slate-900/40 backdrop-blur-[2px]"
      />
      <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl sm:rounded-l-3xl">
        {editando ? (
          <Formulario
            inicial={inicial}
            onCancelar={() => (inicial.id ? setEditando(false) : fechar())}
            onSalvo={(i) => {
              setEditando(false);
              onSalvo(i);
            }}
            confirmar={confirmar}
          />
        ) : (
          <Detalhe
            ideia={inicial}
            hoje={hoje}
            onFechar={onFechar}
            onEditar={() => setEditando(true)}
            onSalvo={onSalvo}
            onExcluido={onExcluido}
            confirmar={confirmar}
          />
        )}
      </div>
      {janela}
    </div>
  );
}

type Confirmar = ReturnType<typeof useConfirmacao>[0];

function Detalhe({
  ideia,
  hoje,
  onFechar,
  onEditar,
  onSalvo,
  onExcluido,
  confirmar,
}: {
  ideia: Ideia;
  hoje: string;
  onFechar: () => void;
  onEditar: () => void;
  onSalvo: (i: Ideia) => void;
  onExcluido: (id: string) => void;
  confirmar: Confirmar;
}) {
  const supabase = createClient();
  const [erro, setErro] = useState<string | null>(null);
  const t = TIPO_INFO[ideia.tipo];
  const p = progressoInfo(ideia.informacoes);

  async function atualizar(campos: Partial<Pick<Ideia, "status" | "fixada" | "informacoes">>) {
    setErro(null);
    const { data, error } = await supabase
      .from("ti_ideias")
      .update(campos)
      .eq("id", ideia.id)
      .select(SELECT_IDEIA)
      .single();
    if (error) return setErro(error.message);
    onSalvo(normalizarIdeia(data as Record<string, unknown>));
  }

  async function excluir() {
    const ok = await confirmar({
      titulo: "Excluir esta ideia?",
      texto: `"${ideia.titulo}" some de vez. Se só não for pra agora, prefira Arquivar.`,
      confirmar: "Excluir",
      perigo: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("ti_ideias").delete().eq("id", ideia.id);
    if (error) return setErro(error.message);
    onExcluido(ideia.id);
  }

  return (
    <>
      <div className={`relative shrink-0 bg-gradient-to-br ${t.faixa} px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-white sm:rounded-tl-3xl sm:px-7`}>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold backdrop-blur">
            {t.emoji} {t.rotulo}
          </span>
          <button
            type="button"
            onClick={() => atualizar({ fixada: !ideia.fixada })}
            className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold backdrop-blur hover:bg-white/30"
          >
            {ideia.fixada ? "📌 Fixada" : "Fixar"}
          </button>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-lg hover:bg-white/30"
          >
            ✕
          </button>
        </div>
        <h2 className="mt-4 text-2xl font-bold leading-tight">{ideia.titulo}</h2>
        {ideia.subtitulo && <p className="mt-1 text-white/85">{ideia.subtitulo}</p>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
        {erro && <p className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{erro}</p>}

        {/* Status rápido */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {STATUS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => s !== ideia.status && atualizar({ status: s })}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                s === ideia.status ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${STATUS_INFO[s].ponto}`} />
              {STATUS_INFO[s].rotulo}
            </button>
          ))}
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Info rotulo="Quem pediu" valor={ideia.quem_pediu} />
          <Info rotulo="Setor" valor={ideia.setor} />
          <Info rotulo="Responsável" valor={ideia.responsavel} />
          <Info rotulo="Prioridade" valor={PRIORIDADE_INFO[ideia.prioridade].rotulo} />
          <Info rotulo="Início" valor={dataCurta(ideia.data_inicio) || null} />
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Previsão</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-800">
              {ideia.data_prevista ? <Prazo ideia={ideia} hoje={hoje} /> : "—"}
            </dd>
          </div>
          <Info rotulo="Esforço" valor={ideia.esforco} />
          <Info rotulo="Custo estimado" valor={ideia.custo_estimado} />
        </dl>

        <Bloco titulo="O problema / o que resolve" texto={ideia.problema} icone="🎯" />
        <Bloco titulo="Proposta / como fazer" texto={ideia.proposta} icone="🧩" />
        <Bloco titulo="Benefícios" texto={ideia.beneficios} icone="🌟" />

        {ideia.informacoes.length > 0 && (
          <section className="mt-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">🔎 O que precisamos saber</h3>
              {p && (
                <span className="text-xs font-semibold text-slate-500">
                  {p.feitos}/{p.total} · {p.pct}%
                </span>
              )}
            </div>
            <ul className="mt-2 space-y-1.5">
              {ideia.informacoes.map((item, idx) => (
                <li key={idx}>
                  <label className="flex items-start gap-2.5 rounded-xl px-2 py-1.5 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={item.ok}
                      onChange={() =>
                        atualizar({
                          informacoes: ideia.informacoes.map((x, j) => (j === idx ? { ...x, ok: !x.ok } : x)),
                        })
                      }
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <span className={`text-sm ${item.ok ? "text-slate-400 line-through" : "text-slate-700"}`}>
                      {item.texto}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}

        {ideia.topicos.length > 0 && (
          <section className="mt-6">
            <h3 className="text-sm font-bold text-slate-800">🗂️ Tópicos</h3>
            <div className="mt-2 space-y-2">
              {ideia.topicos.map((tp, idx) => (
                <details key={idx} open className="group rounded-2xl border border-slate-200 bg-white">
                  <summary className="flex list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-slate-800">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">
                      {idx + 1}
                    </span>
                    <span className="flex-1">{tp.titulo || "Sem título"}</span>
                    <span className="text-slate-400 transition group-open:rotate-180">⌄</span>
                  </summary>
                  {tp.texto && (
                    <p className="whitespace-pre-wrap border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600">
                      {tp.texto}
                    </p>
                  )}
                </details>
              ))}
            </div>
          </section>
        )}

        {ideia.tags.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-1.5">
            {ideia.tags.map((tag) => (
              <span key={tag} className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                #{tag}
              </span>
            ))}
          </div>
        )}

        <p className="mt-8 text-xs text-slate-400">
          {ideia.criado_por_nome ? `Cadastrada por ${ideia.criado_por_nome}` : "Cadastrada"}
          {ideia.criado_em && ` em ${new Date(ideia.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`}
          {ideia.atualizado_em &&
            ` · atualizada em ${new Date(ideia.atualizado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}`}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-slate-100 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7">
        <button
          type="button"
          onClick={excluir}
          className="rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
        >
          Excluir
        </button>
        <button
          type="button"
          onClick={onEditar}
          className="ml-auto rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-slate-700"
        >
          ✏️ Editar
        </button>
      </div>
    </>
  );
}

function Info({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{rotulo}</dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-slate-800">{valor || "—"}</dd>
    </div>
  );
}

function Bloco({ titulo, texto, icone }: { titulo: string; texto: string | null; icone: string }) {
  if (!texto) return null;
  return (
    <section className="mt-6">
      <h3 className="text-sm font-bold text-slate-800">
        {icone} {titulo}
      </h3>
      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{texto}</p>
    </section>
  );
}

/* ───────────────────────── Formulário ───────────────────────── */

function Formulario({
  inicial,
  onCancelar,
  onSalvo,
  confirmar,
}: {
  inicial: Ideia;
  onCancelar: () => void;
  onSalvo: (i: Ideia) => void;
  confirmar: Confirmar;
}) {
  const supabase = createClient();
  const [f, setF] = useState(inicial);
  const [tagsTexto, setTagsTexto] = useState(inicial.tags.join(", "));
  const [novaInfo, setNovaInfo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  function set<K extends keyof Ideia>(k: K, v: Ideia[K]) {
    setF((x) => ({ ...x, [k]: v }));
  }
  const txt = (k: keyof Ideia) => (e: { target: { value: string } }) => set(k, (e.target.value || null) as never);

  function addInfo() {
    if (!novaInfo.trim()) return;
    set("informacoes", [...f.informacoes, { texto: novaInfo.trim(), ok: false }]);
    setNovaInfo("");
  }

  function moverTopico(i: number, d: -1 | 1) {
    const lista = [...f.topicos];
    const j = i + d;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    set("topicos", lista);
  }

  async function removerTopico(i: number) {
    const tp = f.topicos[i];
    if ((tp.titulo || tp.texto) && !(await confirmar({ titulo: "Remover este tópico?", confirmar: "Remover", perigo: true }))) return;
    set("topicos", f.topicos.filter((_, j) => j !== i));
  }

  async function salvar() {
    setErro(null);
    if (!f.titulo.trim()) return setErro("Dê um título para a ideia.");
    if (f.data_inicio && f.data_prevista && f.data_prevista < f.data_inicio) {
      return setErro("A previsão não pode ser antes do início.");
    }
    const limpo = (v: string | null) => (v && v.trim() ? v.trim() : null);
    const pendente = novaInfo.trim() ? [{ texto: novaInfo.trim(), ok: false }] : [];
    const payload = {
      titulo: f.titulo.trim(),
      subtitulo: limpo(f.subtitulo),
      tipo: f.tipo,
      status: f.status,
      prioridade: f.prioridade,
      quem_pediu: limpo(f.quem_pediu),
      setor: limpo(f.setor),
      responsavel: limpo(f.responsavel),
      problema: limpo(f.problema),
      proposta: limpo(f.proposta),
      beneficios: limpo(f.beneficios),
      informacoes: [...f.informacoes, ...pendente].filter((i) => i.texto.trim()),
      topicos: f.topicos.filter((t) => t.titulo.trim() || t.texto.trim()),
      tags: separarTags(tagsTexto),
      esforco: limpo(f.esforco),
      custo_estimado: limpo(f.custo_estimado),
      data_inicio: f.data_inicio || null,
      data_prevista: f.data_prevista || null,
      fixada: f.fixada,
    };
    setSalvando(true);
    const res = f.id
      ? await supabase.from("ti_ideias").update(payload).eq("id", f.id).select(SELECT_IDEIA).single()
      : await supabase.from("ti_ideias").insert(payload).select(SELECT_IDEIA).single();
    setSalvando(false);
    if (res.error) return setErro(res.error.message);
    onSalvo(normalizarIdeia(res.data as Record<string, unknown>));
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-7">
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{f.id ? "Editando" : "Nova ideia"}</p>
          <h2 className="truncate text-lg font-bold text-slate-800">{f.titulo || "Sem título"}</h2>
        </div>
        <button
          type="button"
          onClick={onCancelar}
          aria-label="Cancelar"
          className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-slate-500 hover:bg-slate-100"
        >
          ✕
        </button>
      </div>

      <form
        className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-5 sm:px-7"
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
      >
        <Secao titulo="Identificação">
          <input
            className={`${inputCls} text-base font-semibold`}
            placeholder="Título *  (ex.: Wi-Fi novo no bloco B)"
            value={f.titulo}
            onChange={(e) => set("titulo", e.target.value)}
            maxLength={120}
            autoFocus
          />
          <input
            className={inputCls}
            placeholder="Subtítulo / resumo em uma linha"
            value={f.subtitulo ?? ""}
            onChange={txt("subtitulo")}
            maxLength={160}
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TIPOS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => set("tipo", t)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${
                  f.tipo === t ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                <span className="mr-1">{TIPO_INFO[t].emoji}</span>
                {TIPO_INFO[t].rotulo}
              </button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Campo rotulo="Status">
              <select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value as StatusIdeia)}>
                {STATUS.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_INFO[s].rotulo}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Prioridade">
              <div className="flex rounded-xl border border-slate-200 p-1">
                {PRIORIDADES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => set("prioridade", p)}
                    className={`flex-1 rounded-lg py-1.5 text-sm font-semibold transition ${
                      f.prioridade === p ? "bg-slate-800 text-white" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {PRIORIDADE_INFO[p].rotulo}
                  </button>
                ))}
              </div>
            </Campo>
          </div>
        </Secao>

        <Secao titulo="Pessoas">
          <div className="grid gap-2 sm:grid-cols-3">
            <Campo rotulo="Quem pediu">
              <input className={inputCls} placeholder="Nome" value={f.quem_pediu ?? ""} onChange={txt("quem_pediu")} maxLength={80} />
            </Campo>
            <Campo rotulo="Setor">
              <input className={inputCls} placeholder="Ex.: Recepção" value={f.setor ?? ""} onChange={txt("setor")} maxLength={80} />
            </Campo>
            <Campo rotulo="Responsável">
              <input className={inputCls} placeholder="Quem toca" value={f.responsavel ?? ""} onChange={txt("responsavel")} maxLength={80} />
            </Campo>
          </div>
        </Secao>

        <Secao titulo="A ideia">
          <Campo rotulo="🎯 O problema / o que resolve">
            <textarea className={`${inputCls} min-h-24`} value={f.problema ?? ""} onChange={txt("problema")} placeholder="Qual dor isso resolve? Pra quem?" />
          </Campo>
          <Campo rotulo="🧩 Proposta / como fazer">
            <textarea className={`${inputCls} min-h-24`} value={f.proposta ?? ""} onChange={txt("proposta")} placeholder="Como a gente imagina a solução" />
          </Campo>
          <Campo rotulo="🌟 Benefícios">
            <textarea className={`${inputCls} min-h-20`} value={f.beneficios ?? ""} onChange={txt("beneficios")} placeholder="O que melhora, quanto economiza…" />
          </Campo>
        </Secao>

        <Secao titulo="🔎 O que precisamos saber" dica="Informações, dúvidas ou dados que faltam. Marque conforme conseguir.">
          <ul className="space-y-1.5">
            {f.informacoes.map((item, i) => (
              <li key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <input
                  type="checkbox"
                  checked={item.ok}
                  onChange={() => set("informacoes", f.informacoes.map((x, j) => (j === i ? { ...x, ok: !x.ok } : x)))}
                  className="h-4 w-4 accent-emerald-600"
                  aria-label="Já sabemos"
                />
                <input
                  className="min-w-0 flex-1 bg-transparent text-sm text-slate-700 outline-none"
                  value={item.texto}
                  onChange={(e) => set("informacoes", f.informacoes.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
                />
                <button
                  type="button"
                  onClick={() => set("informacoes", f.informacoes.filter((_, j) => j !== i))}
                  aria-label="Remover"
                  className="text-slate-400 hover:text-rose-600"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="Ex.: orçamento do fornecedor, planta do bloco…"
              value={novaInfo}
              onChange={(e) => setNovaInfo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addInfo();
                }
              }}
            />
            <button type="button" onClick={addInfo} className="shrink-0 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-200">
              Adicionar
            </button>
          </div>
        </Secao>

        <Secao titulo="🗂️ Tópicos" dica="Divida a ideia em temas: etapas, anotações, riscos, links…">
          <div className="space-y-3">
            {f.topicos.map((tp, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-500">
                    {i + 1}
                  </span>
                  <input
                    className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none placeholder:text-slate-400"
                    placeholder="Título do tópico"
                    value={tp.titulo}
                    onChange={(e) => set("topicos", f.topicos.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))}
                  />
                  <button type="button" onClick={() => moverTopico(i, -1)} disabled={i === 0} aria-label="Subir" className="rounded-lg px-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30">
                    ↑
                  </button>
                  <button type="button" onClick={() => moverTopico(i, 1)} disabled={i === f.topicos.length - 1} aria-label="Descer" className="rounded-lg px-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30">
                    ↓
                  </button>
                  <button type="button" onClick={() => removerTopico(i)} aria-label="Remover tópico" className="rounded-lg px-1.5 text-slate-400 hover:text-rose-600">
                    ✕
                  </button>
                </div>
                <textarea
                  className="mt-2 min-h-20 w-full resize-y rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-slate-200"
                  placeholder="Anotações deste tópico"
                  value={tp.texto}
                  onChange={(e) => set("topicos", f.topicos.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => set("topicos", [...f.topicos, { titulo: "", texto: "" }])}
            className="w-full rounded-2xl border-2 border-dashed border-slate-200 py-3 text-sm font-semibold text-slate-500 hover:border-slate-300 hover:text-slate-700"
          >
            + Adicionar tópico
          </button>
        </Secao>

        <Secao titulo="📅 Prazos e esforço">
          <div className="grid gap-2 sm:grid-cols-2">
            <Campo rotulo="Início">
              <input type="date" className={inputCls} value={f.data_inicio ?? ""} onChange={txt("data_inicio")} />
            </Campo>
            <Campo rotulo="Previsão de entrega">
              <input type="date" className={inputCls} value={f.data_prevista ?? ""} onChange={txt("data_prevista")} />
            </Campo>
            <Campo rotulo="Esforço médio">
              <input className={inputCls} placeholder="Ex.: 2 semanas, 10h" value={f.esforco ?? ""} onChange={txt("esforco")} maxLength={60} />
            </Campo>
            <Campo rotulo="Custo estimado">
              <input className={inputCls} placeholder="Ex.: R$ 3.500" value={f.custo_estimado ?? ""} onChange={txt("custo_estimado")} maxLength={60} />
            </Campo>
          </div>
        </Secao>

        <Secao titulo="🏷️ Tags">
          <input className={inputCls} placeholder="Separe por vírgula: rede, PMS, automação" value={tagsTexto} onChange={(e) => setTagsTexto(e.target.value)} />
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={f.fixada} onChange={(e) => set("fixada", e.target.checked)} className="h-4 w-4 accent-slate-800" />
            📌 Fixar no topo
          </label>
        </Secao>

        <button type="submit" className="hidden" />
      </form>

      <div className="shrink-0 border-t border-slate-100 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7">
        {erro && <p className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{erro}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onCancelar} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            Cancelar
          </button>
          <button
            type="button"
            onClick={salvar}
            disabled={salvando}
            className="ml-auto rounded-xl bg-slate-800 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-slate-700 disabled:opacity-60"
          >
            {salvando ? "Salvando…" : f.id ? "Salvar alterações" : "Cadastrar ideia"}
          </button>
        </div>
      </div>
    </>
  );
}

function Secao({ titulo, dica, children }: { titulo: string; dica?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-bold text-slate-800">{titulo}</h3>
      {dica && <p className="mt-0.5 text-xs text-slate-500">{dica}</p>}
      <div className="mt-3 space-y-2.5">{children}</div>
    </section>
  );
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-500">{rotulo}</span>
      {children}
    </label>
  );
}
