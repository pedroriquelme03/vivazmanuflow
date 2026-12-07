"use client";

import { useState } from "react";
import { montarHtmlChecklist, type RelatorioChecklist } from "@/lib/checklist-relatorio-pdf";
import { agoraSp } from "@/lib/relatorio-exportar";

/** Botão "Relatório PDF" do checklist finalizado: abre o relatório e chama a impressão. */
export function BotaoPdfChecklist({ relatorio }: { relatorio: RelatorioChecklist }) {
  const [aviso, setAviso] = useState<string | null>(null);

  function abrir() {
    // A janela precisa abrir no mesmo clique, senão o navegador bloqueia.
    const janela = window.open("", "_blank");
    if (!janela) {
      setAviso("O navegador bloqueou a janela do PDF. Libere pop-ups para este site.");
      return;
    }
    setAviso(null);
    janela.document.open();
    janela.document.write(montarHtmlChecklist(relatorio, agoraSp()));
    janela.document.close();
  }

  return (
    <div className="mb-3 flex flex-wrap items-center justify-end gap-2 print:hidden">
      {aviso && <span className="text-xs text-red-700">{aviso}</span>}
      <button
        type="button"
        onClick={abrir}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" />
        </svg>
        Relatório PDF
      </button>
    </div>
  );
}
