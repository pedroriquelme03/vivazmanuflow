"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Origem = {
  inspecaoId: string;
  checklist: string;
  local: string | null;
  aplicadoEm: string;
  podeAbrir: boolean;
};

/**
 * "Aberto pelo checklist X": mostra de qual checklist aplicado o chamado veio,
 * com link quando a pessoa enxerga esse checklist. Sem vínculo (ou banco sem o
 * SQL), não mostra nada.
 */
export function OrigemChecklist({ demandaId, className = "" }: { demandaId: string; className?: string }) {
  const [origem, setOrigem] = useState<Origem | null>(null);

  useEffect(() => {
    let vivo = true;
    const supabase = createClient();
    void supabase.rpc("chamado_origem_checklist", { p_demanda_ids: [demandaId] }).then(({ data }) => {
      const linha = data?.[0];
      if (!vivo) return;
      setOrigem(
        linha
          ? {
              inspecaoId: linha.inspecao_id,
              checklist: linha.checklist,
              local: linha.local,
              aplicadoEm: linha.aplicado_em,
              podeAbrir: linha.pode_abrir,
            }
          : null,
      );
    });
    return () => {
      vivo = false;
    };
  }, [demandaId]);

  if (!origem) return null;
  const quando = new Date(origem.aplicadoEm).toLocaleDateString("pt-BR");
  const conteudo = (
    <>
      <span className="block text-xs text-slate-500">Aberto pelo checklist</span>
      <span className="font-semibold text-slate-800">📋 {origem.checklist}</span>
      <span className="block text-xs text-slate-500">
        {[origem.local, quando].filter(Boolean).join(" · ")}
      </span>
    </>
  );
  const caixa = `block rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm ${className}`;
  return origem.podeAbrir ? (
    <Link href={`/governanca/inspecao/${origem.inspecaoId}`} className={`${caixa} hover:bg-slate-100`}>
      {conteudo}
      <span className="mt-1 block text-xs font-semibold text-brand-700">Ver checklist →</span>
    </Link>
  ) : (
    <div className={caixa}>{conteudo}</div>
  );
}
