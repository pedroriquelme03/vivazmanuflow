"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ICONE_DESTINO, ROTULO_DESTINO, type DestinoChamado } from "@/lib/ambiente-equipe";
import { normalizarBusca, tempoDesde } from "@/lib/governanca";
import {
  COLUNAS_CHAMADO_GOV,
  colunaDoChamado,
  ordenarChamados,
  type ChamadoGov,
  type ColunaChamadoGov,
} from "@/lib/quadro-chamados-gov";
import { PrioridadeBadge, inputCls } from "../ui";
import { DetalheChamadoGov } from "./DetalheChamadoGov";

export type QuadroOpcao = {
  setorId: string;
  nome: string;
  destino: DestinoChamado;
  ativo: boolean;
  /** Dois setores com o mesmo destino (ex.: Vivaz e Aquamania): mostra o nome do setor. */
  mostrarNome: boolean;
};

/** Governança e Zeladoria no mesmo rosa antigo do Checklist da Governança (o ícone diferencia). */
const ROSA = {
  aba: "bg-[#b05a7e] text-white",
  faixa: "border-t-[#bc6d8e]",
  fundo: "bg-[#fbf5f7] text-[#7c3656] ring-[#ebcdd9]",
};
const TEMA: Record<string, typeof ROSA> = { governanca: ROSA, zeladoria: ROSA };
const TEMA_PADRAO = ROSA;

const COR_COLUNA: Record<ColunaChamadoGov, string> = {
  abertos: "bg-red-500",
  atribuidos: "bg-amber-500",
  andamento: "bg-sky-500",
  encerrados: "bg-emerald-500",
};

export function QuadroChamadosGov({
  quadros,
  setorId,
  rotulo,
  destino,
  chamados,
  equipe,
}: {
  quadros: QuadroOpcao[];
  setorId: string;
  rotulo: string;
  destino: DestinoChamado;
  chamados: ChamadoGov[];
  equipe: { id: string; nome: string }[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [busca, setBusca] = useState("");
  const [agora, setAgora] = useState<number | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  // No celular mostra uma coluna por vez (abas); no computador, as quatro lado a lado.
  const [colunaCelular, setColunaCelular] = useState<ColunaChamadoGov>("abertos");
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tema = TEMA[destino] ?? TEMA_PADRAO;

  // Realtime: chamado novo ou mudado neste setor atualiza o quadro.
  useEffect(() => {
    const recarregar = () => {
      if (espera.current) clearTimeout(espera.current);
      espera.current = setTimeout(() => router.refresh(), 800);
    };
    const canal = supabase
      .channel(`chamados-gov-${setorId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "demandas", filter: `gov_setor_destino_id=eq.${setorId}` },
        recarregar,
      )
      .subscribe();
    return () => {
      if (espera.current) clearTimeout(espera.current);
      supabase.removeChannel(canal);
    };
  }, [supabase, router, setorId]);

  // Relógio só no cliente, depois da hidratação.
  useEffect(() => {
    const primeiro = setTimeout(() => setAgora(Date.now()), 0);
    const t = setInterval(() => setAgora(Date.now()), 60000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
    };
  }, []);

  const filtrados = useMemo(() => {
    const q = normalizarBusca(busca);
    if (!q) return chamados;
    return chamados.filter((c) =>
      normalizarBusca(
        [c.titulo, c.descricao, c.sublocal, c.solicitante, c.responsavel, c.checklist].filter(Boolean).join(" "),
      ).includes(q),
    );
  }, [chamados, busca]);

  const porColuna = useMemo(() => {
    const mapa: Record<ColunaChamadoGov, ChamadoGov[]> = { abertos: [], atribuidos: [], andamento: [], encerrados: [] };
    for (const c of filtrados) mapa[colunaDoChamado(c.status)].push(c);
    mapa.encerrados.sort((a, b) => (b.concluido_em ?? b.criado_em).localeCompare(a.concluido_em ?? a.criado_em));
    for (const k of ["abertos", "atribuidos", "andamento"] as const) mapa[k] = ordenarChamados(mapa[k]);
    return mapa;
  }, [filtrados]);

  const aberto = chamados.find((c) => c.id === abertoId) ?? null;

  return (
    <div>
      {quadros.length > 1 && (
        <nav className="mb-4 flex flex-wrap gap-2" aria-label="Quadros de chamados">
          {quadros.map((q) => (
            <Link
              key={q.setorId}
              href={`/governanca/chamados?setor=${q.setorId}`}
              aria-current={q.ativo ? "page" : undefined}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                q.ativo ? (TEMA[q.destino] ?? TEMA_PADRAO).aba : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {ICONE_DESTINO[q.destino]} {ROTULO_DESTINO[q.destino]}
              {q.mostrarNome && q.nome !== ROTULO_DESTINO[q.destino] ? ` · ${q.nome}` : ""}
            </Link>
          ))}
        </nav>
      )}

      <div className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 ring-1 ${tema.fundo}`}>
        <p className="text-base font-bold">
          {ICONE_DESTINO[destino]} Quadro da {rotulo}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs">
            {porColuna.abertos.length} esperando aceite · {equipe.length}{" "}
            {equipe.length === 1 ? "pessoa na equipe" : "pessoas na equipe"}
          </p>
          <Link
            href={`/chamados/abrir?tipo=${destino}&volta=quadro`}
            className={`rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition hover:opacity-90 ${tema.aba}`}
          >
            + Abrir chamado
          </Link>
        </div>
      </div>

      {equipe.length === 0 && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          A equipe da {rotulo} ainda não tem ninguém cadastrado. Cadastre em{" "}
          <Link href="/governanca/admin/colaboradores" className="font-semibold underline">
            Cadastros › Colaboradores
          </Link>{" "}
          para poder escolher quem faz cada chamado.
        </p>
      )}

      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por local, pedido, quem pediu, quem faz…"
        className={`${inputCls} mb-4 sm:max-w-md`}
        aria-label="Buscar chamados"
      />

      <nav className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 md:hidden" aria-label="Colunas do quadro">
        {COLUNAS_CHAMADO_GOV.map((col) => {
          const ativa = col.id === colunaCelular;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setColunaCelular(col.id)}
              aria-pressed={ativa}
              className={`rounded-lg px-1 py-2 text-[11px] font-semibold leading-tight transition ${
                ativa ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
              }`}
            >
              <span className="block">{col.titulo}</span>
              <span className={`mt-0.5 inline-flex min-w-5 justify-center rounded-full px-1.5 text-[11px] text-white ${COR_COLUNA[col.id]}`}>
                {porColuna[col.id].length}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUNAS_CHAMADO_GOV.map((col) => (
          <section
            key={col.id}
            className={`rounded-2xl border border-slate-200 border-t-4 bg-slate-50 p-3 ${tema.faixa} ${
              col.id === colunaCelular ? "" : "hidden md:block"
            }`}
          >
            <header className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <span className={`h-2 w-2 rounded-full ${COR_COLUNA[col.id]}`} aria-hidden />
                {col.titulo}
              </h2>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                {porColuna[col.id].length}
              </span>
            </header>
            <p className="mb-3 text-[11px] text-slate-500">{col.ajuda}</p>
            <ul className="space-y-2">
              {porColuna[col.id].map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setAbertoId(c.id)}
                    className="w-full rounded-xl bg-white p-3 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-slate-300"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{c.titulo}</p>
                      <PrioridadeBadge prioridade={c.prioridade} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {[c.sublocal, c.solicitante && `por ${c.solicitante}`].filter(Boolean).join(" · ")}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {c.responsavel ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">👤 {c.responsavel}</span>
                      ) : (
                        col.id === "abertos" && (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700">Aceitar</span>
                        )
                      )}
                      {c.gov_inspecao_id && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">📋 Checklist</span>
                      )}
                      {c.anexos > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">📷 {c.anexos}</span>}
                      {c.status === "cancelada" && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 font-medium text-slate-700">Cancelado</span>
                      )}
                      {agora !== null && (
                        <span className="ml-auto text-slate-400">{tempoDesde(c.concluido_em ?? c.criado_em, agora)}</span>
                      )}
                    </div>
                  </button>
                </li>
              ))}
              {porColuna[col.id].length === 0 && (
                <li className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-400">Nenhum</li>
              )}
            </ul>
          </section>
        ))}
      </div>

      {aberto && (
        <DetalheChamadoGov
          chamado={aberto}
          equipe={equipe}
          rotulo={rotulo}
          onFechar={() => setAbertoId(null)}
          onMudou={() => router.refresh()}
        />
      )}
    </div>
  );
}
