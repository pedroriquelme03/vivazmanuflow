import { redirect } from "next/navigation";
import { getPerfil, rotaInicial } from "@/lib/auth";
import { periodoDoFiltro } from "@/lib/atividade";
import { createClient } from "@/lib/supabase/server";
import { PainelComAmbiente } from "@/components/PainelComAmbiente";
import { LogsApp } from "./LogsApp";

export const dynamic = "force-dynamic";

const PERIODOS = [1, 7, 30, 90] as const;
const LIMITE = 5000;

/** Hora do pedido (fora do componente). */
function agoraMs() {
  return Date.now();
}

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ dias?: string; de?: string; ate?: string }>;
}) {
  const perfil = await getPerfil();
  if (!perfil) redirect("/login?next=/admin/logs");
  if (perfil.role !== "admin") redirect(rotaInicial(perfil.role, perfil.ambientes));

  const agora = agoraMs();
  const periodo = periodoDoFiltro(await searchParams, agora, PERIODOS);

  const supabase = await createClient();
  let sessoesQ = supabase
    .from("sessoes_uso")
    .select("*")
    .gte("ultimo_sinal", periodo.desdeIso)
    .order("inicio", { ascending: false })
    .limit(LIMITE);
  let logsQ = supabase
    .from("atividade_log")
    .select("*")
    .gte("criado_em", periodo.desdeIso)
    .order("criado_em", { ascending: false })
    .limit(LIMITE);
  if (periodo.ateIso) {
    sessoesQ = sessoesQ.lte("inicio", periodo.ateIso);
    logsQ = logsQ.lte("criado_em", periodo.ateIso);
  }
  const [sessoesRes, logsRes, equipeRes] = await Promise.all([
    sessoesQ,
    logsQ,
    supabase.from("usuarios").select("id, nome").eq("ativo", true).order("nome"),
  ]);

  const erro = sessoesRes.error ?? logsRes.error;
  const semTabela = Boolean(
    erro && (erro.code === "42P01" || erro.code === "PGRST205" || erro.message.includes("schema cache")),
  );

  return (
    <PainelComAmbiente perfil={perfil}>
      <LogsApp
        dias={periodo.dias}
        de={periodo.de}
        ate={periodo.ate}
        periodos={[...PERIODOS]}
        agora={agora}
        sessoes={sessoesRes.data ?? []}
        logs={logsRes.data ?? []}
        equipe={equipeRes.data ?? []}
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
