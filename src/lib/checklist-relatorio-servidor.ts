/**
 * Só no servidor: busca no banco o checklist aplicado e monta o relatório.
 * Com o cliente de serviço (link sem login, envio automático) ou o da pessoa.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerDestino, ROTULO_DESTINO } from "@/lib/ambiente-equipe";
import {
  SELECT_INSPECAO_RELATORIO,
  SELECT_RESPOSTAS_RELATORIO,
  montarRelatorioChecklist,
} from "@/lib/checklist-relatorio-dados";
import { resumirChecklist } from "@/lib/checklist-relatorio-pdf";
import type { Database } from "@/lib/database.types";

type Filtro = { id: string } | { token: string };

export async function carregarRelatorio(supabase: SupabaseClient<Database>, filtro: Filtro) {
  const consulta = supabase.from("gov_inspecoes").select(SELECT_INSPECAO_RELATORIO);
  const { data: insp, error } = await ("id" in filtro
    ? consulta.eq("id", filtro.id)
    : consulta.eq("relatorio_token", filtro.token)
  ).maybeSingle();
  if (error) throw error;
  if (!insp) return null;

  const { data: respostas, error: eResp } = await supabase
    .from("gov_respostas")
    .select(SELECT_RESPOSTAS_RELATORIO)
    .eq("inspecao_id", insp.id);
  if (eResp) throw eResp;

  const relatorio = montarRelatorioChecklist(insp, respostas ?? [], (p) => {
    const destino = lerDestino((p as { destino?: string | null }).destino) ?? "manutencao";
    return `${ROTULO_DESTINO[destino]}: ${p.o_que_fazer}`;
  });
  return { inspecao: insp, relatorio, resumo: resumirChecklist(relatorio.itens) };
}
