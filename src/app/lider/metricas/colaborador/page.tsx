import { redirect } from "next/navigation";
import { getPerfil, rotaInicial } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PainelComAmbiente } from "@/components/PainelComAmbiente";
import { pessoaDoAmbiente, recursoAmbienteAusente } from "@/lib/ambiente-equipe";
import { resolverAmbiente } from "@/lib/resolver-ambiente";
import { AbasRelatorios } from "../AbasRelatorios";
import { RelatorioColaborador } from "./RelatorioColaborador";

export const dynamic = "force-dynamic";

export default async function RelatorioColaboradorPage() {
  const perfil = await getPerfil();
  if (!perfil) redirect("/login?next=/lider/metricas/colaborador");
  if (perfil.role === "colaborador" || perfil.role === "solicitante") {
    redirect(rotaInicial(perfil.role, perfil.ambientes));
  }

  const supabase = await createClient();
  const ambiente = await resolverAmbiente(perfil.ambientes, perfil.role);
  // Por enquanto só a manutenção tem o relatório de atividades.
  if (ambiente !== "manutencao") redirect("/lider/metricas");

  const [equipeRes, { data: propriedades }] = await Promise.all([
    supabase
      .from("usuarios")
      .select("id, nome, ativo, ambientes")
      .eq("role", "colaborador")
      .order("nome"),
    supabase.from("propriedades").select("id, nome").eq("ativo", true).order("nome"),
  ]);

  // Inativos entram também: o histórico de quem já saiu continua consultável.
  let colaboradores: { id: string; nome: string }[];
  if (equipeRes.error && recursoAmbienteAusente(equipeRes.error.message)) {
    const legado = await supabase
      .from("usuarios")
      .select("id, nome, ativo")
      .eq("role", "colaborador")
      .order("nome");
    colaboradores = (legado.data ?? []).map((p) => ({
      id: p.id,
      nome: p.ativo ? p.nome : `${p.nome} (inativo)`,
    }));
  } else {
    colaboradores = (equipeRes.data ?? [])
      .filter((p) => pessoaDoAmbiente(p.ambientes, ambiente))
      .map((p) => ({ id: p.id, nome: p.ativo ? p.nome : `${p.nome} (inativo)` }));
  }

  return (
    <PainelComAmbiente perfil={perfil}>
      <main className="mx-auto w-full min-h-0 min-w-0 max-w-5xl flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:py-6">
        <AbasRelatorios ativa="colaborador" />
        <RelatorioColaborador
          colaboradores={colaboradores}
          propriedades={propriedades ?? []}
        />
      </main>
    </PainelComAmbiente>
  );
}
