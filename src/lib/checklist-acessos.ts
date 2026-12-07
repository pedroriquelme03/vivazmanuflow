import type { createClient } from "@/lib/supabase/server";
import type { GovPapel } from "@/lib/governanca";
import { SEM_ACESSOS_SETOR, type AcessosSetor } from "@/lib/menu-checklist";
import { CODIGO_REGISTRO_RECREACAO } from "@/lib/recreacao-metricas";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Setor Governança: o relatório diário das UHs é só dele. */
export function ehSetorGovernanca(nome: string) {
  return /^governan[cç]a$/i.test(nome.trim());
}

/** Setor Zeladoria: usa o mesmo rosa da Governança no Checklist. */
export function ehSetorZeladoria(nome: string) {
  return /^zeladoria$/i.test(nome.trim());
}

/**
 * O checklist de registro da Recreação e se a pessoa pode ver as métricas:
 * admin, ou líder marcado no setor do checklist (Checklist > Setores).
 * Quem só aplica não vê.
 */
export async function acessoRecreacao(supabase: Supabase, usuarioId: string, papel: GovPapel) {
  const { data: processo } = await supabase
    .from("gov_processos")
    .select("id, nome, setor_id")
    .eq("codigo_origem", CODIGO_REGISTRO_RECREACAO)
    .maybeSingle();
  if (!processo) return { processo: null, pode: false };
  if (papel === "admin") return { processo, pode: true };
  if (papel !== "lider") return { processo, pode: false };
  const { data } = await supabase
    .from("gov_usuario_setores")
    .select("setor_id")
    .eq("usuario_id", usuarioId)
    .eq("setor_id", processo.setor_id)
    .maybeSingle();
  return { processo, pode: Boolean(data) };
}

/** O que o menu mostra conforme o setor da pessoa (o banco confere de novo em cada tela). */
export async function acessosDoSetor(supabase: Supabase, usuarioId: string, papel: GovPapel | null): Promise<AcessosSetor> {
  if (!papel) return SEM_ACESSOS_SETOR;
  const [{ data: meus }, recreacao, quadros] = await Promise.all([
    supabase.from("gov_usuario_setores").select("gov_setores(nome)").eq("usuario_id", usuarioId),
    papel === "admin" ? Promise.resolve({ pode: true }) : acessoRecreacao(supabase, usuarioId, papel),
    // Separado: sem o SQL dos chamados de Governança/Zeladoria, só este falha.
    papel === "lider"
      ? supabase
          .from("gov_usuario_setores")
          .select("gov_setores!inner(destino_chamado)")
          .eq("usuario_id", usuarioId)
          .not("gov_setores.destino_chamado", "is", null)
          .limit(1)
      : Promise.resolve({ data: [] }),
  ]);
  // Quem está na Governança ou na Zeladoria (mesmo com outros setores, ex.:
  // Manutenção) vê o Checklist rosa. O relatório das UHs continua só da Governança.
  const daGovernanca = (meus ?? []).some((m) => m.gov_setores && ehSetorGovernanca(m.gov_setores.nome));
  const daZeladoria = (meus ?? []).some((m) => m.gov_setores && ehSetorZeladoria(m.gov_setores.nome));
  return {
    governanca: papel === "admin" || daGovernanca,
    recreacao: recreacao.pode,
    corGovernanca: daGovernanca || daZeladoria,
    chamados: papel === "admin" || (quadros.data ?? []).length > 0,
  };
}
