import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirGovernanca } from "@/lib/governanca-acesso";
import { corNota } from "@/lib/governanca";
import { formatarDataCurta, hojeEmSaoPaulo } from "@/lib/checklist-inspecao";
import { notaDaInspecao, resumoDoDia, type InspecaoDoDia } from "@/lib/checklist-resumo-dia";
import { COR_SITUACAO, chamadoPendente, rotuloSituacao, situacaoChamado } from "@/lib/checklist-chamado";
import { GovernancaShell } from "../../../GovernancaShell";
import { AbasRelatorios, Kpi, PrioridadeBadge, StatusBadge, Titulo, Vazio, btnSecundario, cardCls, inputCls } from "../../../ui";

export const dynamic = "force-dynamic";

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

/** "aaaa-mm-dd" deslocado em dias (sem passar por fuso). */
function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Data e hora no horário de Brasília (o servidor roda em UTC). */
function quando(iso: string, soHora = false) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    ...(soHora ? {} : { day: "2-digit", month: "2-digit" }),
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function rotuloLocal(a: { numero: string; tipo: string } | null) {
  if (!a) return null;
  return a.tipo === "area" ? a.numero : `UH ${a.numero}`;
}

export default async function ResumoDoDiaPage({ searchParams }: { searchParams: Promise<{ data?: string }> }) {
  const { perfil, papel } = await exigirGovernanca("/governanca/admin/relatorios/dia", true);
  const hoje = hojeEmSaoPaulo();
  const { data: bruta } = await searchParams;
  const dia = bruta && RE_DATA.test(bruta) && bruta <= hoje ? bruta : hoje;

  const supabase = await createClient();
  const [{ data: inspecoes, error }, { data: abertos }] = await Promise.all([
    supabase
      .from("gov_inspecoes")
      .select(
        "id, status, criado_em, finalizada_em, gov_processos(nome), gov_acomodacoes(numero, tipo), gov_camareiras(nome), usuarios(nome), gov_respostas(resposta, pergunta_texto, pergunta_peso, gov_planos_acao(id))",
      )
      .eq("data_referencia", dia)
      .order("criado_em"),
    // Chamados abertos pelo checklist que ainda não foram dados como resolvidos (de qualquer dia).
    supabase
      .from("gov_planos_acao")
      .select(
        "id, o_que_fazer, prioridade, onde, criado_em, demanda_id, chamado_token, resolvido_em, gov_respostas!inner(pergunta_texto, gov_inspecoes!inner(id, gov_processos(nome), gov_acomodacoes(numero, tipo)))",
      )
      .not("demanda_id", "is", null)
      .is("resolvido_em", null)
      .order("criado_em")
      .limit(300),
  ]);

  const lista: (InspecaoDoDia & { criadoEm: string; finalizadaEm: string | null })[] = (inspecoes ?? []).map((i) => ({
    id: i.id,
    status: i.status,
    criadoEm: i.criado_em,
    finalizadaEm: i.finalizada_em,
    checklist: i.gov_processos?.nome ?? "Checklist",
    local: rotuloLocal(i.gov_acomodacoes),
    colaborador: i.gov_camareiras?.nome ?? null,
    aplicador: i.usuarios?.nome ?? null,
    respostas: i.gov_respostas.map((r) => ({
      resposta: r.resposta,
      pergunta: r.pergunta_texto,
      peso: Number(r.pergunta_peso ?? 1),
      chamados: r.gov_planos_acao.length,
    })),
  }));
  const resumo = resumoDoDia(lista);

  // Situação de cada chamado no setor que recebeu (sem o SQL, todos contam como abertos).
  const planos = abertos ?? [];
  const { data: situacoes } = planos.length
    ? await supabase.rpc("gov_situacao_chamados", { p_plano_ids: planos.map((p) => p.id) })
    : { data: [] };
  const statusDe = new Map((situacoes ?? []).map((s) => [s.plano_id, s]));
  const chamados = planos.map((p) => ({ ...p, situacao: situacaoChamado(statusDe.get(p.id)?.status, true) }));
  const pendentes = chamados.filter((c) => chamadoPendente(c.situacao));
  const concluidosNoDia = chamados.filter(
    (c) => c.situacao === "concluido" && statusDe.get(c.id)?.concluido_em?.slice(0, 10) === dia,
  ).length;

  return (
    <GovernancaShell perfil={perfil} papel={papel} largo>
      <AbasRelatorios atual="dia" />
      <Titulo
        titulo={dia === hoje ? "Resumo de hoje" : `Resumo de ${formatarDataCurta(dia)}`}
        subtitulo="Checklists do dia, objeções de cada local e os chamados que ainda estão com a manutenção."
      />

      <form className={`${cardCls} mb-6 flex flex-wrap items-end gap-3 print:hidden`}>
        <Link href={`?data=${somarDias(dia, -1)}`} className={btnSecundario} aria-label="Dia anterior">
          ←
        </Link>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Dia</span>
          <input type="date" name="data" defaultValue={dia} max={hoje} className={inputCls} />
        </label>
        <button type="submit" className={btnSecundario}>
          Ver
        </button>
        {dia < hoje && (
          <Link href={`?data=${somarDias(dia, 1)}`} className={btnSecundario} aria-label="Dia seguinte">
            →
          </Link>
        )}
      </form>

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error.message}</p>}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi titulo="Finalizados" valor={resumo.finalizadas} cor="text-slate-800" />
        <Kpi titulo="Em aberto" valor={resumo.emAberto} cor={resumo.emAberto ? "text-amber-600" : "text-slate-800"} />
        <Kpi
          titulo="Nota média"
          valor={resumo.media === null ? "—" : resumo.media.toLocaleString("pt-BR")}
          cor={resumo.media === null ? "text-slate-400" : corNota(resumo.media)}
        />
        <Kpi titulo="Objeções" valor={resumo.objecoes} cor={resumo.objecoes ? "text-red-600" : "text-slate-800"} />
        <Kpi titulo="Chamados abertos no dia" valor={resumo.chamados} cor="text-slate-800" />
      </div>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold text-slate-800">Objeções por local</h2>
        {resumo.objecoesPorLocal.length === 0 ? (
          <Vazio texto="Nenhum item reprovado neste dia." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {resumo.objecoesPorLocal.map((l) => (
              <div key={l.local} className={cardCls}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{l.local}</span>
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                    {l.total} {l.total === 1 ? "objeção" : "objeções"}
                  </span>
                </div>
                <ul className="space-y-1 text-sm">
                  {l.itens.map((item, i) => (
                    <li key={`${item.inspecaoId}-${i}`} className="flex items-start justify-between gap-2">
                      <Link href={`/governanca/inspecao/${item.inspecaoId}`} className="text-slate-700 hover:underline">
                        ✕ {item.pergunta}
                        <span className="text-xs text-slate-400"> · {item.checklist}</span>
                      </Link>
                      {item.comChamado && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          🔧 chamado
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-800">Chamados com a manutenção</h2>
          <span className="text-sm text-slate-500">
            {pendentes.length} em aberto
            {concluidosNoDia > 0 && ` · ${concluidosNoDia} concluído${concluidosNoDia > 1 ? "s" : ""} neste dia`}
          </span>
        </div>
        {pendentes.length === 0 ? (
          <Vazio texto="Nenhum chamado do checklist esperando a manutenção." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Aberto em</th>
                  <th className="px-4 py-3 font-medium">Local</th>
                  <th className="px-4 py-3 font-medium">O que fazer</th>
                  <th className="px-4 py-3 font-medium">Situação</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {pendentes.map((c) => {
                  const insp = c.gov_respostas.gov_inspecoes;
                  return (
                    <tr key={c.id} className="border-t border-slate-100 align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{quando(c.criado_em)}</td>
                      <td className="px-4 py-3">{c.onde || rotuloLocal(insp.gov_acomodacoes) || insp.gov_processos?.nome || "—"}</td>
                      <td className="px-4 py-3">
                        <span className="text-slate-800">{c.o_que_fazer}</span>
                        <span className="ml-2">
                          <PrioridadeBadge prioridade={c.prioridade} />
                        </span>
                        <p className="text-xs text-slate-400">Item: {c.gov_respostas.pergunta_texto}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${COR_SITUACAO[c.situacao]}`}>
                          {rotuloSituacao(c.situacao, statusDe.get(c.id)?.destino)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Link href={`/governanca/inspecao/${insp.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                          Ver checklist
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-slate-800">Checklists do dia</h2>
        {lista.length === 0 ? (
          <Vazio texto={`Nenhum checklist em ${formatarDataCurta(dia)}.`} />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Início</th>
                  <th className="px-4 py-3 font-medium">Checklist</th>
                  <th className="px-4 py-3 font-medium">Local</th>
                  <th className="px-4 py-3 font-medium">Colaborador</th>
                  <th className="px-4 py-3 font-medium">Aplicado por</th>
                  <th className="px-4 py-3 font-medium">Objeções</th>
                  <th className="px-4 py-3 font-medium">Nota</th>
                  <th className="px-4 py-3 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((i) => {
                  const nota = i.status === "finalizada" ? notaDaInspecao(i) : null;
                  const objecoes = i.respostas.filter((r) => r.resposta === "nao").length;
                  return (
                    <tr key={i.id} className="border-t border-slate-100">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{quando(i.criadoEm, true)}</td>
                      <td className="px-4 py-3">
                        <Link href={`/governanca/inspecao/${i.id}`} className="font-medium text-slate-800 hover:underline">
                          {i.checklist}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{i.local ?? "—"}</td>
                      <td className="px-4 py-3">{i.colaborador ?? "—"}</td>
                      <td className="px-4 py-3">{i.aplicador ?? "—"}</td>
                      <td className={`px-4 py-3 ${objecoes ? "font-semibold text-red-600" : "text-slate-400"}`}>{objecoes}</td>
                      <td className={`px-4 py-3 font-semibold ${nota === null ? "text-slate-400" : corNota(nota)}`}>{nota ?? "—"}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={i.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </GovernancaShell>
  );
}
