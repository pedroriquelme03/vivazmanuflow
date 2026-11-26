"use client";

import { useRouter } from "next/navigation";
import { corNota } from "@/lib/governanca";
import type { FechamentoColaborador } from "@/lib/checklist-fechamento";
import { formatarDataCurta } from "@/lib/checklist-inspecao";
import { Kpi, Vazio, btnPrimario, btnSecundario, cardCls, inputCls, labelCls } from "../../ui";

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function nomeMes(mes: string) {
  const [ano, m] = mes.split("-");
  return `${MESES[Number(m) - 1]} de ${ano}`;
}

const numeroBr = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Um checklist do mês, para a planilha detalhada. */
export type DetalheChecklist = {
  colaborador: string;
  setor: string;
  data: string;
  checklist: string;
  local: string;
  aplicador: string;
  nao: number;
  nota: number;
};

/** Planilha CSV (separada por ponto e vírgula, que o Excel em português abre direto). */
function baixarCsv(nome: string, linhas: (string | number)[][]) {
  const csv = linhas
    .map((linha) => linha.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export function FechamentoMes({
  mes,
  setor,
  setores,
  linhas,
  detalhes,
  media,
}: {
  mes: string;
  setor: string;
  setores: { id: string; nome: string }[];
  linhas: FechamentoColaborador[];
  detalhes: DetalheChecklist[];
  media: number | null;
}) {
  const router = useRouter();
  const nomeDoSetor = setores.find((s) => s.id === setor)?.nome;
  const sufixo = `${mes}${nomeDoSetor ? `-${nomeDoSetor.toLowerCase().replace(/\s+/g, "-")}` : ""}`;

  function ir(proximo: { mes?: string; setor?: string }) {
    const p = new URLSearchParams({ mes: proximo.mes ?? mes });
    const s = proximo.setor ?? setor;
    if (s) p.set("setor", s);
    router.push(`/governanca/admin/fechamento?${p}`);
  }

  function planilhaRh() {
    baixarCsv(`notas-checklist-${sufixo}.csv`, [
      ["Colaborador", "Setor", "Checklists no mês", "Itens Não (objeções)", "Média das notas (0-100)", "Menor nota", "Maior nota", "Nota de produtividade (100-300)"],
      ...linhas.map((l) => [l.nome, l.setor ?? "", l.vistorias, l.nao, numeroBr(l.media), l.menor, l.maior, l.produtividade]),
    ]);
  }

  function planilhaDetalhada() {
    baixarCsv(`notas-checklist-detalhado-${sufixo}.csv`, [
      ["Data", "Colaborador", "Setor", "Checklist", "Local", "Aplicado por", "Itens Não", "Nota (0-100)"],
      ...detalhes.map((d) => [formatarDataCurta(d.data), d.colaborador, d.setor, d.checklist, d.local, d.aplicador, d.nao, d.nota]),
    ]);
  }

  const total = linhas.reduce((s, l) => s + l.vistorias, 0);

  return (
    <>
      <div className={`${cardCls} mb-6 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between`}>
        <div className="flex flex-wrap gap-3">
          <label className="block">
            <span className={labelCls}>Mês</span>
            <input
              type="month"
              className={inputCls}
              value={mes}
              onChange={(e) => e.target.value && ir({ mes: e.target.value })}
            />
          </label>
          <label className="block">
            <span className={labelCls}>Setor do colaborador</span>
            <select className={inputCls} value={setor} onChange={(e) => ir({ setor: e.target.value })}>
              <option value="">Todos os setores</option>
              {setores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimario} disabled={linhas.length === 0} onClick={planilhaRh}>
            Baixar planilha para o RH
          </button>
          <button type="button" className={btnSecundario} disabled={detalhes.length === 0} onClick={planilhaDetalhada}>
            Baixar todos os checklists
          </button>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-3">
        <Kpi titulo="Checklists com nota" valor={total} cor="text-slate-800" />
        <Kpi titulo="Colaboradores" valor={linhas.length} cor="text-slate-800" />
        <Kpi
          titulo="Média geral"
          valor={media === null ? "—" : `${numeroBr(media)}%`}
          cor={media === null ? "text-slate-400" : corNota(media)}
        />
      </div>

      <p className="mb-4 text-sm text-slate-500">
        A nota de cada checklist é a que aparece no fim dele (de 0 a 100, com o peso de cada pergunta). A nota do mês é a
        média dessas notas. A produtividade converte a média para a escala do RH: média 0 = 100 e média 100 = 300. Entram
        os checklists finalizados com colaborador avaliado, pela data do checklist.
      </p>

      {linhas.length === 0 ? (
        <Vazio texto={`Nenhum checklist finalizado com colaborador avaliado em ${nomeMes(mes)}.`} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Colaborador</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Setor</th>
                <th className="px-4 py-3 font-medium">Checklists</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Objeções</th>
                <th className="px-4 py-3 font-medium">Média</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">Menor – maior</th>
                <th className="px-4 py-3 font-medium">Produtividade</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{l.nome}</td>
                  <td className="hidden px-4 py-3 text-slate-500 sm:table-cell">{l.setor ?? "—"}</td>
                  <td className="px-4 py-3">{l.vistorias}</td>
                  <td className="hidden px-4 py-3 text-slate-500 sm:table-cell">{l.nao}</td>
                  <td className={`px-4 py-3 font-semibold ${corNota(l.media)}`}>{numeroBr(l.media)}%</td>
                  <td className="hidden px-4 py-3 text-slate-500 md:table-cell">
                    {l.menor} – {l.maior}
                  </td>
                  <td className="px-4 py-3 text-base font-bold text-slate-800">{l.produtividade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
