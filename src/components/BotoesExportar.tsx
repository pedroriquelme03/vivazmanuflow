"use client";

import { useState } from "react";
import {
  baixarRelatorioCsv,
  imprimirRelatorio,
  type RelatorioDoc,
} from "@/lib/relatorio-exportar";

/**
 * Botões "PDF" e "Excel" para qualquer relatório. `montar` é chamado só no
 * clique (pode buscar dados); devolve null quando não há o que exportar.
 */
export function BotoesExportar({
  montar,
  arquivo,
  desabilitado,
}: {
  montar: () => RelatorioDoc | null | Promise<RelatorioDoc | null>;
  /** Nome do arquivo sem extensão. */
  arquivo: string;
  desabilitado?: boolean;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function exportar(formato: "pdf" | "csv") {
    setAviso(null);
    // A janela do PDF precisa abrir no mesmo clique, senão o navegador bloqueia.
    const janela = formato === "pdf" ? window.open("", "_blank") : null;
    setOcupado(true);
    try {
      const doc = await montar();
      if (!doc) {
        janela?.close();
        setAviso("Nada para exportar com esses filtros.");
        return;
      }
      if (formato === "csv") {
        baixarRelatorioCsv(`${arquivo}.csv`, doc);
      } else if (janela) {
        imprimirRelatorio(doc, janela);
      } else {
        setAviso("O navegador bloqueou a janela do PDF. Libere pop-ups para este site.");
      }
    } catch (e) {
      janela?.close();
      setAviso(e instanceof Error ? e.message : "Não deu para exportar.");
    } finally {
      setOcupado(false);
    }
  }

  const cls =
    "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
      {aviso && <span className="text-xs text-red-700">{aviso}</span>}
      <span className="text-xs text-slate-500">{ocupado ? "Gerando…" : "Exportar:"}</span>
      <button
        type="button"
        className={cls}
        disabled={desabilitado || ocupado}
        onClick={() => exportar("pdf")}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" />
        </svg>
        PDF
      </button>
      <button
        type="button"
        className={cls}
        disabled={desabilitado || ocupado}
        onClick={() => exportar("csv")}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16" />
        </svg>
        Excel
      </button>
    </div>
  );
}
