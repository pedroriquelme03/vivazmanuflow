import { createClient } from "@/lib/supabase/server";
import { exigirGovernanca } from "@/lib/governanca-acesso";
import { ROTULO_DESTINO, lerDestino } from "@/lib/ambiente-equipe";
import type { ChamadoGov } from "@/lib/quadro-chamados-gov";
import { GovernancaShell } from "../GovernancaShell";
import { Erro, Titulo, Vazio } from "../ui";
import { QuadroChamadosGov } from "./QuadroChamadosGov";

export const dynamic = "force-dynamic";

const SQL_FALTANDO =
  "Falta rodar no Supabase os SQL 20261208120000_chamado_governanca_tipo.sql e depois 20261208130000_chamado_governanca_zeladoria.sql.";

/**
 * Quadro de chamados da Governança e da Zeladoria. Vê quem cuida do setor que
 * recebe (admin ou líder marcado nele, em Cadastros › Setores).
 */
export default async function ChamadosGovPage({
  searchParams,
}: {
  searchParams: Promise<{ quadro?: string; setor?: string }>;
}) {
  const { perfil, papel } = await exigirGovernanca("/governanca/chamados", "equipe");
  const { quadro, setor: setorPedido } = await searchParams;

  const supabase = await createClient();
  const { data: quadros, error } = await supabase.rpc("gov_quadros_chamado");
  const lista = quadros ?? [];
  const pedido = lerDestino(quadro);
  const setor =
    lista.find((q) => q.setor_id === setorPedido) ??
    lista.find((q) => q.destino === pedido) ??
    lista[0] ??
    null;

  const [chamadosRes, equipeRes] = setor
    ? await Promise.all([
        supabase.rpc("gov_chamados_quadro", { p_setor_id: setor.setor_id }),
        supabase
          .from("gov_camareiras")
          .select("id, nome")
          .eq("setor_id", setor.setor_id)
          .eq("ativo", true)
          .order("nome"),
      ])
    : [null, null];

  const destino = lerDestino(setor?.destino) ?? "governanca";

  return (
    <GovernancaShell perfil={perfil} papel={papel} largo>
      <Titulo
        titulo="Chamados"
        subtitulo="Chamados para a Governança e a Zeladoria, abertos pelos checklists e pelos solicitantes. Aceite escolhendo quem da equipe vai fazer."
      />
      <Erro texto={error ? SQL_FALTANDO : (chamadosRes?.error?.message ?? null)} />
      {!error && !setor && (
        <Vazio texto="Você não cuida de nenhum setor que recebe chamados. O admin marca os líderes da Governança e da Zeladoria em Cadastros › Setores." />
      )}
      {setor && (
        <QuadroChamadosGov
          key={setor.setor_id}
          quadros={lista.map((q) => ({
            setorId: q.setor_id,
            nome: q.nome,
            destino: lerDestino(q.destino) ?? "governanca",
            ativo: q.setor_id === setor.setor_id,
            mostrarNome: lista.filter((o) => o.destino === q.destino).length > 1,
          }))}
          setorId={setor.setor_id}
          rotulo={ROTULO_DESTINO[destino]}
          destino={destino}
          chamados={(chamadosRes?.data ?? []) as ChamadoGov[]}
          equipe={equipeRes?.data ?? []}
        />
      )}
    </GovernancaShell>
  );
}
