"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { logout } from "@/lib/logout";
import type { Perfil } from "@/lib/auth";
import { AvisoPush } from "@/components/AvisoPush";
import { ChamadosNaFila } from "@/components/FilaEnvio";
import { EscolherArea } from "@/components/EscolherArea";
import {
  DESTINOS_CHAMADO,
  ROTULO_DESTINO,
  listaAmbientes,
  type DestinoChamado,
} from "@/lib/ambiente-equipe";
import {
  STATUS_BADGE,
  STATUS_LABEL,
  formatarData,
  nomeSublocal,
} from "@/lib/demanda-ui";
import { PrioridadeTag } from "@/components/PrioridadeTag";
import type { Enums } from "@/lib/database.types";
import { SolicitanteNav } from "./SolicitanteNav";

export type ChamadoSolicitante = {
  id: string;
  titulo: string;
  status: Enums<"demanda_status">;
  prioridade: Enums<"demanda_prioridade">;
  criado_em: string;
  ambiente: DestinoChamado | "checklist" | null;
  sublocal: string | null;
  sistema?: { nome: string } | null;
  token_acompanhamento: string;
  local: { nome: string } | null;
  propriedade: { nome: string } | null;
};

export function chamadosDoAmbiente(
  lista: ChamadoSolicitante[],
  ambiente: DestinoChamado,
) {
  return lista.filter((c) => (c.ambiente ?? "manutencao") === ambiente);
}

export function chamadoEncerrado(status: ChamadoSolicitante["status"]) {
  return status === "concluida" || status === "cancelada";
}

export function chamadosVisiveis(
  lista: ChamadoSolicitante[],
  ambiente: DestinoChamado,
  historico: boolean,
) {
  return chamadosDoAmbiente(lista, ambiente).filter((c) =>
    historico ? chamadoEncerrado(c.status) : !chamadoEncerrado(c.status),
  );
}

function lerAba(valor: string | undefined): "abrir" | "chamados" | "perfil" {
  if (valor === "chamados" || valor === "perfil") return valor;
  return "abrir";
}

export function SolicitantePainel({
  perfil,
  chamados,
  abaInicial,
}: {
  perfil: Perfil;
  chamados: ChamadoSolicitante[];
  abaInicial?: string;
}) {
  const aba = lerAba(abaInicial);
  const permitidos = listaAmbientes(perfil.ambientes);
  // Governança e Zeladoria: qualquer solicitante abre chamado para elas.
  const areasAbrir: DestinoChamado[] = [...permitidos, "governanca", "zeladoria"];
  const primeiroNome = perfil.nome.split(" ")[0];
  const abertos = useMemo(
    () =>
      chamados.filter(
        (c) => c.status !== "concluida" && c.status !== "cancelada",
      ).length,
    [chamados],
  );

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AvisoPush />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-6 pb-28">
        {aba === "abrir" && (
          <EscolherArea
            nome={primeiroNome}
            ambientes={areasAbrir}
            rota="/solicitante/abrir"
            className="min-h-[calc(100dvh-8.5rem)]"
          />
        )}
        {aba === "chamados" && (
          <AbaChamados
            chamados={chamados}
            ambientes={permitidos}
            filtroInicial={permitidos.includes("ti") ? "ti" : "manutencao"}
          />
        )}
        {aba === "perfil" && <AbaPerfil perfil={perfil} />}
      </main>
      <SolicitanteNav badgeChamados={abertos} />
    </div>
  );
}

/**
 * Lista "Meus chamados" com filtro por área e aberto/histórico. Aparecem as áreas
 * de `ambientes` e as outras em que a pessoa tem chamado (ex.: Zeladoria).
 */
export function AbaChamados({
  chamados,
  ambientes,
  filtroInicial,
}: {
  chamados: ChamadoSolicitante[];
  ambientes: readonly DestinoChamado[];
  filtroInicial: DestinoChamado;
}) {
  const [filtro, onFiltro] = useState<DestinoChamado>(filtroInicial);
  const [historico, onHistorico] = useState(false);
  const lista = useMemo(
    () => chamadosVisiveis(chamados, filtro, historico),
    [chamados, filtro, historico],
  );
  const nomeAmbiente = ROTULO_DESTINO[filtro];
  const abas = DESTINOS_CHAMADO.filter(
    (d) =>
      d === filtro ||
      ambientes.includes(d) ||
      chamados.some((c) => (c.ambiente ?? "manutencao") === d),
  );
  const varias = abas.length > 1;
  return (
    <>
      <h1 className="text-xl font-bold">Meus chamados</h1>
      <p className="mt-0.5 text-sm text-slate-500">
        {varias
          ? "Cada área fica numa lista separada."
          : `Seus chamados de ${nomeAmbiente}.`}
      </p>

      {varias && (
        <div
          className={`mt-4 grid gap-1 rounded-3xl bg-slate-100 p-1 text-sm font-semibold ${
            abas.length === 2 ? "grid-cols-2" : abas.length === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"
          }`}
        >
          {abas.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onFiltro(d)}
              className={`rounded-full px-3 py-2 ${
                filtro === d ? `${COR_ABA[d]} text-white shadow` : "cursor-pointer text-slate-500"
              }`}
            >
              {ROTULO_DESTINO[d]}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-semibold">
        <button
          type="button"
          onClick={() => onHistorico(false)}
          className={`rounded-full px-3 py-2 ${
            !historico
              ? "bg-white text-slate-800 shadow"
              : "cursor-pointer text-slate-500"
          }`}
        >
          Em aberto
        </button>
        <button
          type="button"
          onClick={() => onHistorico(true)}
          className={`rounded-full px-3 py-2 ${
            historico
              ? "bg-white text-slate-800 shadow"
              : "cursor-pointer text-slate-500"
          }`}
        >
          Histórico
        </button>
      </div>

      {!historico && <ChamadosNaFila ambiente={filtro} />}

      {lista.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-400">
          {historico
            ? `Nenhum chamado de ${nomeAmbiente} no histórico.`
            : `Nenhum chamado de ${nomeAmbiente} em aberto.`}
        </div>
      ) : (
        <div className="mt-5 grid gap-3">
          {lista.map((c) => (
            <Link
              key={c.id}
              href={`/acompanhar/${c.token_acompanhamento}`}
              className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-300"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {c.titulo}
                </p>
                <PrioridadeTag prioridade={c.prioridade} />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {c.sistema?.nome
                  ? `Sistema: ${c.sistema.nome}`
                  : nomeSublocal(c.sublocal, c.local?.nome) ||
                    c.propriedade?.nome ||
                    "—"}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[c.status]}`}
                >
                  {STATUS_LABEL[c.status]}
                </span>
                <span className="text-[11px] text-slate-400">
                  {formatarData(c.criado_em)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

const COR_ABA: Record<DestinoChamado, string> = {
  ti: "bg-[#1E293B]",
  manutencao: "bg-brand-600",
  governanca: "bg-[#b05a7e]",
  zeladoria: "bg-[#b05a7e]",
};

function AbaPerfil({ perfil }: { perfil: Perfil }) {
  const iniciais = perfil.nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <>
      <h1 className="text-xl font-bold">Perfil</h1>
      <p className="mt-0.5 text-sm text-slate-500">Seus dados de acesso.</p>
      <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-lg font-bold text-white">
            {iniciais || "S"}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900">
              {perfil.nome}
            </p>
            <p className="text-sm text-slate-500">Solicitante</p>
          </div>
        </div>
        <dl className="mt-5 grid gap-3 border-t border-slate-100 pt-4 text-sm">
          <div>
            <dt className="text-xs text-slate-400">E-mail</dt>
            <dd className="font-medium text-slate-700">
              {perfil.email ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Local principal</dt>
            <dd className="font-medium text-slate-700">
              {perfil.propriedade_nome ?? "Todos"}
            </dd>
          </div>
        </dl>
      </div>
      <form action={logout} className="mt-4">
        <button
          type="submit"
          className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-base font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Sair da conta
        </button>
      </form>
    </>
  );
}
