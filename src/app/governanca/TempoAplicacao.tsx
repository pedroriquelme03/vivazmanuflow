import Link from "next/link";
import { formatarDuracao } from "@/lib/governanca";
import { duracaoMinutos } from "@/lib/checklist-inspecao";
import { inicioEFim } from "@/lib/checklist-painel";
import { cardCls } from "./ui";

export type TempoChecklist = {
  processo_id: string;
  checklist: string;
  setor: string | null;
  finalizadas: number;
  media_min: number;
};

export type AplicacaoComTempo = {
  id: string;
  titulo: string;
  detalhe: string;
  inicio: string;
  fim: string;
};

/**
 * Tempo de aplicação no Início: a média de cada checklist e, ao tocar em um
 * deles (?tempo=id), quanto durou cada uma das últimas aplicações.
 */
export function TempoAplicacao({
  modelos,
  selecionado,
  aplicacoes,
  erro,
}: {
  modelos: TempoChecklist[];
  selecionado: string | null;
  aplicacoes: AplicacaoComTempo[];
  erro: string | null;
}) {
  const modelo = modelos.find((m) => m.processo_id === selecionado);
  return (
    <section id="tempo" className={`${cardCls} mb-6 scroll-mt-4`}>
      <h2 className="text-sm font-semibold text-slate-700">Tempo de aplicação</h2>
      <p className="mt-0.5 text-xs text-slate-500">
        Média de todos os checklists finalizados, do início ao fim (as pausas contam). Toque em um para ver cada
        aplicação.
      </p>
      {erro ? (
        <p className="mt-4 text-sm text-red-700">{erro}</p>
      ) : modelos.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Nenhum checklist finalizado ainda.</p>
      ) : (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {modelos.map((m) => {
              const ativo = m.processo_id === selecionado;
              return (
                <li key={m.processo_id}>
                  <Link
                    href={ativo ? "/governanca" : `/governanca?tempo=${m.processo_id}`}
                    scroll={false}
                    aria-current={ativo ? "true" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-2 py-2 transition ${ativo ? "bg-brand-50" : "hover:bg-slate-50"}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">{m.checklist}</p>
                      <p className="text-xs text-slate-500">
                        {[m.setor, `${m.finalizadas} ${m.finalizadas === 1 ? "aplicação" : "aplicações"}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-slate-800" title="Tempo médio">
                      {formatarDuracao(m.media_min)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {modelo ? (
            <div className="min-w-0 border-t border-slate-100 pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
              <h3 className="text-sm font-semibold text-slate-700">{modelo.checklist}</h3>
              <p className="text-xs text-slate-500">
                {aplicacoes.length < modelo.finalizadas
                  ? `Últimas ${aplicacoes.length} de ${modelo.finalizadas} aplicações`
                  : "Todas as aplicações"}
              </p>
              <ul className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {aplicacoes.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/governanca/inspecao/${a.id}`}
                      className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-slate-800">{inicioEFim(a.inicio, a.fim)}</p>
                        <p className="truncate text-xs text-slate-500">
                          {[a.titulo, a.detalhe].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-bold text-slate-800">
                        {formatarDuracao(duracaoMinutos(a.inicio, a.fim))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="hidden self-center text-center text-sm text-slate-400 lg:block">
              Escolha um checklist para ver o tempo de cada aplicação.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
