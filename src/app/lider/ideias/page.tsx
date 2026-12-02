import { redirect } from "next/navigation";
import { getPerfil, rotaInicial } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PainelComAmbiente } from "@/components/PainelComAmbiente";
import { resolverAmbiente } from "@/lib/resolver-ambiente";
import { normalizarIdeia, type Ideia } from "@/lib/ideias-ti";
import { IdeiasApp } from "./IdeiasApp";

export const dynamic = "force-dynamic";

const MIGRACAO = "supabase/migrations/20261202200000_ideias_ti.sql";

export default async function IdeiasPage() {
  const perfil = await getPerfil();
  if (!perfil) redirect("/login?next=/lider/ideias");
  if (perfil.role === "colaborador" || perfil.role === "solicitante") {
    redirect(rotaInicial(perfil.role, perfil.ambientes));
  }

  const ambiente = await resolverAmbiente(perfil.ambientes, perfil.role);
  if (ambiente !== "ti") redirect("/lider");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ti_ideias")
    .select("*, criador:usuarios!ti_ideias_criado_por_fkey(nome)")
    .order("atualizado_em", { ascending: false });

  let ideias: Ideia[] = [];
  let aviso: string | null = null;
  if (error) {
    aviso = `Rode o SQL em ${MIGRACAO} no Supabase para liberar as ideias.`;
  } else {
    ideias = (data ?? []).map((linha) => normalizarIdeia(linha as Record<string, unknown>));
  }

  return (
    <PainelComAmbiente perfil={perfil}>
      <IdeiasApp ideiasIniciais={ideias} aviso={aviso} meuNome={perfil.nome} />
    </PainelComAmbiente>
  );
}
