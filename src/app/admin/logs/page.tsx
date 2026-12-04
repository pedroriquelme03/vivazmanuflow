import { redirect } from "next/navigation";
import { getPerfil, rotaInicial } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PainelComAmbiente } from "@/components/PainelComAmbiente";
import { LogsApp } from "./LogsApp";

export const dynamic = "force-dynamic";

const PERIODOS = [1, 7, 30, 90] as const;
const LIMITE = 3000;

/** Agora e o começo do período (fora do componente: hora do pedido). */
function periodo(dias: number) {
  const agora = Date.now();
  return { agora, desde: new Date(agora - dias * 24 * 60 * 60 * 1000).toISOString() };
}

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ dias?: string }>;
}) {
  const perfil = await getPerfil();
  if (!perfil) redirect("/login?next=/admin/logs");
  if (perfil.role !== "admin") redirect(rotaInicial(perfil.role, perfil.ambientes));

  const { dias: diasQuery } = await searchParams;
  const dias = PERIODOS.find((d) => String(d) === diasQuery) ?? 7;
  const { agora, desde } = periodo(dias);

  const supabase = await createClient();
  const [sessoesRes, logsRes] = await Promise.all([
    supabase
      .from("sessoes_uso")
      .select("*")
      .gte("ultimo_sinal", desde)
      .order("inicio", { ascending: false })
      .limit(LIMITE),
    supabase
      .from("atividade_log")
      .select("*")
      .gte("criado_em", desde)
      .order("criado_em", { ascending: false })
      .limit(LIMITE),
  ]);

  const erro = sessoesRes.error ?? logsRes.error;
  const semTabela = Boolean(
    erro && (erro.code === "42P01" || erro.code === "PGRST205" || erro.message.includes("schema cache")),
  );

  return (
    <PainelComAmbiente perfil={perfil}>
      <LogsApp
        dias={dias}
        periodos={[...PERIODOS]}
        agora={agora}
        sessoes={sessoesRes.data ?? []}
        logs={logsRes.data ?? []}
        cortado={(logsRes.data?.length ?? 0) >= LIMITE}
        aviso={
          semTabela
            ? "Os logs ainda não estão ligados. Rode o SQL supabase/migrations/20261204120000_logs_atividade.sql no Supabase."
            : erro
              ? `Não deu para carregar os logs: ${erro.message}`
              : null
        }
      />
    </PainelComAmbiente>
  );
}
