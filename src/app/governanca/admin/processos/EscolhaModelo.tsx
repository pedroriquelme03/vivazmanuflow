"use client";

import { MODELOS, type ModeloChecklist } from "@/lib/checklist-modelo";
import { labelCls } from "../../ui";

/** Checklist (avalia, com nota) ou Registro (só anota, várias vezes por dia). */
export function EscolhaModelo({ valor, onChange }: { valor: ModeloChecklist; onChange: (m: ModeloChecklist) => void }) {
  return (
    <fieldset>
      <legend className={labelCls}>Modelo</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {MODELOS.map((m) => (
          <label
            key={m.valor}
            className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${
              valor === m.valor ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <input type="radio" name="modelo" className="mt-0.5" checked={valor === m.valor} onChange={() => onChange(m.valor)} />
            <span className="min-w-0">
              <b className="block text-slate-800">{m.rotulo}</b>
              <span className="block text-xs text-slate-500">{m.descricao}</span>
              <span className="block text-xs text-slate-400">{m.exemplo}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
