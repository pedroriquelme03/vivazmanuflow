"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { JanelaCadastro } from "@/components/CadastroUi";
import { formatDataHora } from "@/lib/governanca";
import { STATUS_LABEL } from "@/lib/demanda-ui";
import type { Enums } from "@/lib/database.types";
import { acoesDoChamado, lerDetalhe, type ChamadoGov, type DetalheChamadoGov as Detalhe } from "@/lib/quadro-chamados-gov";
import { PrioridadeBadge, inputCls, labelCls } from "../ui";

const btn = "rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50";

/** Data e hora local para o campo datetime-local (sem segundos). */
function paraCampoData(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Detalhe de um chamado do quadro: o líder aceita escolhendo quem da equipe faz,
 * marca o andamento, conclui, cancela (com motivo) ou reabre.
 */
export function DetalheChamadoGov({
  chamado,
  equipe,
  rotulo,
  onFechar,
  onMudou,
}: {
  chamado: ChamadoGov;
  equipe: { id: string; nome: string }[];
  rotulo: string;
  onFechar: () => void;
  onMudou: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null);
  const [responsavel, setResponsavel] = useState(chamado.responsavel_equipe_id ?? "");
  const [prazo, setPrazo] = useState(paraCampoData(chamado.prazo_confirmado));
  const [motivo, setMotivo] = useState("");
  const [cancelando, setCancelando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const acoes = acoesDoChamado(chamado.status, Boolean(chamado.responsavel_equipe_id));
  const mudouResponsavel = responsavel !== (chamado.responsavel_equipe_id ?? "");
  const mudouPrazo = prazo !== paraCampoData(chamado.prazo_confirmado);

  useEffect(() => {
    let vivo = true;
    void supabase.rpc("gov_chamado_detalhe", { p_demanda_id: chamado.id }).then(({ data, error }) => {
      if (!vivo) return;
      if (error) console.warn("Detalhe do chamado:", error.message);
      setDetalhe(lerDetalhe(data));
    });
    return () => {
      vivo = false;
    };
  }, [supabase, chamado.id, chamado.status, chamado.responsavel_equipe_id]);

  async function executar(acao: () => PromiseLike<{ error: { message: string } | null }>) {
    setSalvando(true);
    setErro(null);
    const { error } = await acao();
    setSalvando(false);
    if (error) return setErro(error.message);
    onMudou();
  }

  function salvarResponsavel() {
    return executar(() =>
      supabase.rpc("gov_atribuir_chamado", {
        p_demanda_id: chamado.id,
        p_equipe_id: responsavel || null,
        p_prazo: prazo ? new Date(prazo).toISOString() : null,
      }),
    );
  }

  function mudarStatus(status: Enums<"demanda_status">, observacao?: string) {
    return executar(() =>
      supabase.rpc("gov_mudar_status_chamado", {
        p_demanda_id: chamado.id,
        p_status: status,
        p_observacao: observacao ?? null,
      }),
    );
  }

  return (
    <JanelaCadastro titulo={chamado.titulo} onFechar={onFechar}>
      <div className="mt-3 space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <PrioridadeBadge prioridade={chamado.prioridade} />
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {STATUS_LABEL[chamado.status as Enums<"demanda_status">] ?? chamado.status}
          </span>
          <span className="text-xs text-slate-500">Aberto em {formatDataHora(chamado.criado_em)}</span>
        </div>

        <dl className="grid gap-2 text-sm">
          {chamado.sublocal && (
            <div>
              <dt className="text-xs text-slate-400">Local</dt>
              <dd className="text-slate-800">{chamado.sublocal}</dd>
            </div>
          )}
          {chamado.solicitante && (
            <div>
              <dt className="text-xs text-slate-400">Quem pediu</dt>
              <dd className="text-slate-800">{chamado.solicitante}</dd>
            </div>
          )}
          {chamado.descricao && (
            <div>
              <dt className="text-xs text-slate-400">Descrição</dt>
              <dd className="whitespace-pre-line text-slate-700">{chamado.descricao}</dd>
            </div>
          )}
          {chamado.status === "cancelada" && chamado.motivo && (
            <div>
              <dt className="text-xs text-slate-400">Motivo do cancelamento</dt>
              <dd className="text-slate-700">{chamado.motivo}</dd>
            </div>
          )}
        </dl>

        {chamado.gov_inspecao_id && (
          <Link
            href={`/governanca/inspecao/${chamado.gov_inspecao_id}`}
            className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200 hover:bg-slate-100"
          >
            <span>
              <span className="block text-xs text-slate-500">Aberto pelo checklist</span>
              <span className="font-semibold text-slate-800">📋 {chamado.checklist ?? "Checklist"}</span>
            </span>
            <span className="text-xs font-semibold text-brand-700">Ver checklist →</span>
          </Link>
        )}

        {detalhe && detalhe.anexos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {detalhe.anexos.map((a) =>
              a.tipo === "foto" ? (
                <a key={a.url} href={a.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto do Storage */}
                  <img src={a.url} alt="Foto do chamado" className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200" />
                </a>
              ) : (
                <a
                  key={a.url}
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-brand-700 ring-1 ring-slate-200"
                >
                  {a.tipo === "video" ? "🎬 Vídeo" : "📄 Documento"}
                </a>
              ),
            )}
          </div>
        )}

        {acoes.atribuir && (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            <p className="font-semibold text-slate-800">
              {chamado.responsavel_equipe_id ? "Quem vai fazer" : "Aceitar: escolha quem da equipe vai fazer"}
            </p>
            <label className="block">
              <span className={labelCls}>Colaboradora da {rotulo}</span>
              <select className={inputCls} value={responsavel} onChange={(e) => setResponsavel(e.target.value)}>
                <option value="">— Escolha —</option>
                {equipe.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={labelCls}>
                Prazo <span className="font-normal text-slate-400">(opcional)</span>
              </span>
              <input type="datetime-local" className={inputCls} value={prazo} onChange={(e) => setPrazo(e.target.value)} />
            </label>
            {(mudouResponsavel || mudouPrazo) && (
              <button
                type="button"
                disabled={salvando || (!responsavel && !chamado.responsavel_equipe_id)}
                onClick={salvarResponsavel}
                className={`${btn} w-full bg-brand-600 text-white hover:bg-brand-700`}
              >
                {chamado.responsavel_equipe_id
                  ? responsavel
                    ? "Salvar"
                    : "Tirar responsável"
                  : "Aceitar chamado"}
              </button>
            )}
          </div>
        )}

        {cancelando ? (
          <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3">
            <label className="block">
              <span className={labelCls}>Por que cancelar?</span>
              <textarea className={inputCls} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setCancelando(false)} className={`${btn} border border-slate-300 bg-white text-slate-700`}>
                Voltar
              </button>
              <button
                type="button"
                disabled={salvando || !motivo.trim()}
                onClick={() => mudarStatus("cancelada", motivo)}
                className={`${btn} bg-red-600 text-white hover:bg-red-700`}
              >
                Cancelar chamado
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {acoes.iniciar && !mudouResponsavel && (
              <button
                type="button"
                disabled={salvando}
                onClick={() => mudarStatus("em_andamento")}
                className={`${btn} bg-sky-600 text-white hover:bg-sky-700`}
              >
                Começou
              </button>
            )}
            {acoes.concluir && !mudouResponsavel && (
              <button
                type="button"
                disabled={salvando}
                onClick={() => mudarStatus("concluida")}
                className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}
              >
                ✓ Concluído
              </button>
            )}
            {acoes.cancelar && (
              <button
                type="button"
                disabled={salvando}
                onClick={() => setCancelando(true)}
                className={`${btn} border border-red-200 bg-white text-red-700 hover:bg-red-50`}
              >
                Cancelar
              </button>
            )}
            {acoes.reabrir && (
              <button
                type="button"
                disabled={salvando}
                onClick={() => mudarStatus("aberta")}
                className={`${btn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
              >
                Reabrir
              </button>
            )}
          </div>
        )}

        {erro && <p className="text-sm font-medium text-red-700">{erro}</p>}

        {detalhe && detalhe.historico.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Histórico</p>
            <ol className="space-y-1 text-xs text-slate-600">
              {detalhe.historico.map((h, i) => (
                <li key={`${h.criado_em}-${i}`}>
                  <span className="text-slate-400">{formatDataHora(h.criado_em)}</span> ·{" "}
                  {STATUS_LABEL[h.status as Enums<"demanda_status">] ?? h.status}
                  {h.observacao ? ` · ${h.observacao}` : ""}
                  {h.quem ? ` (${h.quem})` : ""}
                </li>
              ))}
            </ol>
          </div>
        )}

        <a
          href={`/acompanhar/${chamado.token}`}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-xs font-semibold text-brand-700 hover:underline"
        >
          Página de acompanhamento do solicitante ↗
        </a>
      </div>
    </JanelaCadastro>
  );
}
