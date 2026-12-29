import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirGovernanca } from "@/lib/governanca-acesso";
import { MIGRATION_HINT_GOV, corNota, erroSchemaGov, formatarDuracao, inspecionaEquipe } from "@/lib/governanca";
import { duracaoMinutos, formatarDataCurta, hojeEmSaoPaulo } from "@/lib/checklist-inspecao";
import { chamadoPendente, situacaoChamado } from "@/lib/checklist-chamado";
import {
  compararComOntem,
  notaDe,
  numerosDoDia,
  porSetor,
  serieDiaria,
  somarDias,
  type Comparacao,
  type InspecaoPainel,
} from "@/lib/checklist-painel";
import { GovernancaShell } from "./GovernancaShell";
import { TempoAplicacao } from "./TempoAplicacao";
import { Erro, StatusBadge, Vazio, cardCls } from "./ui";

export const dynamic = "force-dynamic";

/** Quantas aplicações aparecem ao abrir o tempo de um checklist. */
const ULTIMAS_APLICACOES = 50;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Hora (ou dia e hora, se não for hoje) no horário de Brasília. */
function quando(iso: string, comDia = false) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    ...(comDia ? { day: "2-digit", month: "2-digit" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function rotuloLocal(a: { numero: string; tipo: string } | null) {
  if (!a) return null;
  return a.tipo === "area" ? a.numero : `UH ${a.numero}`;
}

export default async function GovernancaHome({
  searchParams,
}: {
  searchParams: Promise<{ tempo?: string | string[] }>;
}) {
  const { perfil, papel } = await exigirGovernanca("/governanca");
  const equipe = inspecionaEquipe(papel);
  const { tempo } = await searchParams;
  const tempoDe = typeof tempo === "string" && UUID.test(tempo) ? tempo : null;
  const hoje = hojeEmSaoPaulo();
  const ontem = somarDias(hoje, -1);
  const inicioSemana = somarDias(hoje, -6);

  const supabase = await createClient();
  // O banco já filtra: admin vê tudo, líder os setores dele, aplicador só os próprios.
  const [semana, doisDias, abertas, meusSetores, planos, tempos, aplicacoes] = await Promise.all([
    supabase
      .from("gov_inspecoes")
      .select("status, data_referencia")
      .gte("data_referencia", inicioSemana)
      .lte("data_referencia", hoje)
      .eq("status", "finalizada")
      .limit(5000),
    supabase
      .from("gov_inspecoes")
      .select(
        "id, status, data_referencia, criado_em, finalizada_em, inspetor_id, identificacao, gov_processos(nome, gov_setores(nome)), gov_acomodacoes(numero, tipo), gov_camareiras(nome), usuarios(nome), gov_respostas(resposta, pergunta_peso, gov_planos_acao(id))",
      )
      .in("data_referencia", [ontem, hoje])
      .neq("status", "cancelada")
      .order("criado_em", { ascending: false }),
    supabase
      .from("gov_inspecoes")
      .select(
        "id, status, criado_em, data_referencia, inspetor_id, identificacao, gov_processos(nome), gov_acomodacoes(numero, tipo), usuarios(nome)",
      )
      .in("status", ["em_andamento", "pausada"])
      .order("criado_em")
      .limit(100),
    papel === "admin"
      ? Promise.resolve({ data: [] as { gov_setores: { nome: string } | null }[] })
      : supabase.from("gov_usuario_setores").select("gov_setores(nome)").eq("usuario_id", perfil.id),
    // Chamados abertos pelo checklist que a manutenção ainda não resolveu (de qualquer dia).
    equipe
      ? supabase.from("gov_planos_acao").select("id").not("demanda_id", "is", null).is("resolvido_em", null).limit(300)
      : Promise.resolve({ data: [] as { id: string }[] }),
    supabase.rpc("gov_tempo_checklists"),
    tempoDe
      ? supabase
          .from("gov_inspecoes")
          .select(
            "id, criado_em, finalizada_em, identificacao, gov_acomodacoes(numero, tipo), gov_camareiras(nome), usuarios(nome)",
          )
          .eq("processo_id", tempoDe)
          .eq("status", "finalizada")
          .not("finalizada_em", "is", null)
          .order("finalizada_em", { ascending: false })
          .limit(ULTIMAS_APLICACOES)
      : null,
  ]);

  const erro = semana.error ?? doisDias.error ?? abertas.error ?? aplicacoes?.error;

  const recentes = (doisDias.data ?? []).map((i) => ({
    id: i.id,
    status: i.status,
    dataReferencia: i.data_referencia,
    criadoEm: i.criado_em,
    finalizadaEm: i.finalizada_em,
    inspetorId: i.inspetor_id,
    checklist: [i.gov_processos?.nome ?? "Checklist", i.identificacao].filter(Boolean).join(" · "),
    setor: i.gov_processos?.gov_setores?.nome ?? null,
    local: rotuloLocal(i.gov_acomodacoes),
    colaborador: i.gov_camareiras?.nome ?? null,
    aplicador: i.usuarios?.nome ?? null,
    respostas: i.gov_respostas.map((r) => ({
      resposta: r.resposta,
      peso: Number(r.pergunta_peso ?? 1),
      chamados: r.gov_planos_acao.length,
    })),
  }));
  const paraPainel: InspecaoPainel[] = recentes;
  const nHoje = numerosDoDia(paraPainel, hoje);
  const nOntem = numerosDoDia(paraPainel, ontem);
  const setores = porSetor(paraPainel, hoje);
  const serie = serieDiaria(
    (semana.data ?? []).map((i) => ({ status: i.status, dataReferencia: i.data_referencia })),
    hoje,
  );
  const maiorDia = Math.max(1, ...serie.map((d) => d.finalizadas));
  const finalizadasHoje = recentes.filter((i) => i.dataReferencia === hoje && i.status === "finalizada");

  const listaAbertas = abertas.data ?? [];
  const antigas = listaAbertas.filter((i) => i.data_referencia < hoje).length;

  // Situação de cada chamado na Manutenção (pendente = aberto ou em andamento).
  const idsPlanos = (planos.data ?? []).map((p) => p.id);
  const { data: situacoes } = idsPlanos.length
    ? await supabase.rpc("gov_situacao_chamados", { p_plano_ids: idsPlanos })
    : { data: [] };
  const statusDe = new Map((situacoes ?? []).map((s) => [s.plano_id, s.status]));
  const chamadosPendentes = idsPlanos.filter((id) => chamadoPendente(situacaoChamado(statusDe.get(id), true))).length;

  const nomesSetores = (meusSetores.data ?? [])
    .map((s) => s.gov_setores?.nome)
    .filter((n): n is string => Boolean(n))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const escopo =
    papel === "admin"
      ? "Todos os setores"
      : papel === "lider"
        ? nomesSetores.length
          ? `Seus setores: ${nomesSetores.join(", ")}`
          : "Nenhum setor liberado para você ainda"
        : "Os checklists que você preencheu";

  const [ano, mes, dia] = hoje.split("-").map(Number);
  const diaSemana = DIAS_SEMANA[new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()];

  return (
    <GovernancaShell perfil={perfil} papel={papel} largo>
      <Erro texto={erro ? (erroSchemaGov(erro.message, erro.code) ? MIGRATION_HINT_GOV : erro.message) : null} />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Painel de hoje</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {diaSemana}, {formatarDataCurta(hoje)} · {escopo}
          </p>
        </div>
        <Link
          href="/governanca/nova"
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
        >
          <span aria-hidden>✓</span> Preencher checklist
        </Link>
      </div>

      {/* Números do dia */}
      <div className={`mb-6 grid grid-cols-2 gap-3 ${equipe ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        <Cartao
          titulo="Finalizados hoje"
          valor={nHoje.finalizadas}
          comparacao={compararComOntem(nHoje.finalizadas, nOntem.finalizadas, true)}
          ontem={nOntem.finalizadas}
        />
        <Cartao
          titulo="Em aberto agora"
          valor={listaAbertas.length}
          cor={listaAbertas.length ? "text-amber-600" : "text-slate-800"}
          rodape={antigas ? `${antigas} de dias anteriores` : "em andamento ou pausados"}
          rodapeAlerta={antigas > 0}
          href="#em-aberto"
        />
        <Cartao
          titulo="Nota média hoje"
          valor={nHoje.media === null ? "—" : nHoje.media.toLocaleString("pt-BR")}
          cor={nHoje.media === null ? "text-slate-400" : corNota(nHoje.media)}
          comparacao={compararComOntem(nHoje.media, nOntem.media, true, "nota")}
          ontem={nOntem.media === null ? "—" : nOntem.media.toLocaleString("pt-BR")}
        />
        <Cartao
          titulo="Itens com “Não” hoje"
          valor={nHoje.objecoes}
          cor={nHoje.objecoes ? "text-red-600" : "text-slate-800"}
          comparacao={compararComOntem(nHoje.objecoes, nOntem.objecoes, false)}
          ontem={nOntem.objecoes}
        />
        {equipe && (
          <Cartao
            titulo="Chamados com a manutenção"
            valor={chamadosPendentes}
            cor={chamadosPendentes ? "text-red-600" : "text-slate-800"}
            rodape={`${nHoje.chamados} aberto${nHoje.chamados === 1 ? "" : "s"} hoje`}
          />
        )}
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-5">
        {/* Últimos 7 dias */}
        <section className={`${cardCls} lg:col-span-2`}>
          <h2 className="text-sm font-semibold text-slate-700">Finalizados nos últimos 7 dias</h2>
          <div className="mt-4 flex h-36 items-end gap-2" role="img" aria-label="Checklists finalizados por dia">
            {serie.map((d) => {
              const ehHoje = d.data === hoje;
              const [a, m, dd] = d.data.split("-").map(Number);
              const sem = DIAS_SEMANA[new Date(Date.UTC(a, m - 1, dd)).getUTCDay()];
              return (
                <div key={d.data} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  <span className={`text-xs font-semibold ${ehHoje ? "text-brand-700" : "text-slate-500"}`}>
                    {d.finalizadas}
                  </span>
                  <div
                    className={`w-full max-w-10 rounded-t-md ${ehHoje ? "bg-brand-600" : "bg-brand-200"}`}
                    style={{ height: `${Math.max(3, (d.finalizadas / maiorDia) * 100)}%` }}
                    title={`${formatarDataCurta(d.data)}: ${d.finalizadas} finalizado(s)`}
                  />
                  <span className={`text-[11px] ${ehHoje ? "font-bold text-brand-700" : "text-slate-400"}`}>
                    {ehHoje ? "hoje" : sem}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Por setor */}
        <section className={`${cardCls} lg:col-span-3`}>
          <h2 className="text-sm font-semibold text-slate-700">Hoje por setor</h2>
          {setores.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Nenhum checklist hoje ainda.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Setor</th>
                    <th className="px-2 py-2 text-right font-medium">Finalizados</th>
                    <th className="px-2 py-2 text-right font-medium">Em aberto</th>
                    <th className="px-2 py-2 text-right font-medium">“Não”</th>
                    <th className="py-2 pl-2 text-right font-medium">Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {setores.map((s) => (
                    <tr key={s.setor} className="border-t border-slate-100">
                      <td className="py-2 pr-3 font-medium text-slate-800">{s.setor}</td>
                      <td className="px-2 py-2 text-right">{s.finalizadas}</td>
                      <td className={`px-2 py-2 text-right ${s.emAberto ? "font-semibold text-amber-600" : "text-slate-400"}`}>
                        {s.emAberto}
                      </td>
                      <td className={`px-2 py-2 text-right ${s.objecoes ? "font-semibold text-red-600" : "text-slate-400"}`}>
                        {s.objecoes}
                      </td>
                      <td className={`py-2 pl-2 text-right font-semibold ${s.media === null ? "text-slate-400" : corNota(s.media)}`}>
                        {s.media === null ? "—" : s.media.toLocaleString("pt-BR")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <TempoAplicacao
        modelos={tempos.data ?? []}
        selecionado={tempoDe}
        aplicacoes={(aplicacoes?.data ?? []).map((i) => ({
          id: i.id,
          titulo: [i.identificacao, rotuloLocal(i.gov_acomodacoes)].filter(Boolean).join(" · "),
          detalhe: [i.gov_camareiras?.nome, equipe && i.usuarios?.nome && `por ${i.usuarios.nome}`]
            .filter(Boolean)
            .join(" · "),
          inicio: i.criado_em,
          fim: i.finalizada_em ?? i.criado_em,
        }))}
        erro={
          tempos.error
            ? erroSchemaGov(tempos.error.message, tempos.error.code)
              ? "Falta rodar o SQL supabase/migrations/20261229120000_checklist_tempo_aplicacao.sql no Supabase."
              : tempos.error.message
            : null
        }
      />

      {/* Uma lista embaixo da outra, ocupando a largura toda. */}
      <div className="space-y-6">
        {/* Em aberto */}
        <section id="em-aberto" className="scroll-mt-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Em aberto agora ({listaAbertas.length})
          </h2>
          {listaAbertas.length === 0 ? (
            <Vazio texto="Nenhum checklist em andamento." />
          ) : (
            <ul className="space-y-2">
              {listaAbertas.map((i) => {
                const meu = i.inspetor_id === perfil.id;
                const antigo = i.data_referencia < hoje;
                return (
                  <li key={i.id}>
                    <Link
                      href={meu ? `/governanca/nova?continuar=${i.id}` : `/governanca/inspecao/${i.id}`}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {[i.gov_processos?.nome ?? "Checklist", i.identificacao].filter(Boolean).join(" · ")}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {[rotuloLocal(i.gov_acomodacoes), i.usuarios?.nome && `por ${i.usuarios.nome}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        <p className={`text-xs ${antigo ? "font-semibold text-red-600" : "text-slate-400"}`}>
                          {antigo ? `Começou em ${quando(i.criado_em, true)}` : `Começou às ${quando(i.criado_em)}`}
                          {meu ? " · toque para continuar" : ""}
                        </p>
                      </div>
                      <StatusBadge status={i.status} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Finalizados hoje */}
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Finalizados hoje ({finalizadasHoje.length})
            </h2>
            {equipe && (
              <Link href="/governanca/admin/inspecoes" className="text-xs font-semibold text-brand-700 hover:underline">
                Ver todas as inspeções →
              </Link>
            )}
          </div>
          {finalizadasHoje.length === 0 ? (
            <Vazio texto="Nenhum checklist finalizado hoje ainda." />
          ) : (
            <ul className="space-y-2">
              {finalizadasHoje.slice(0, 15).map((i) => {
                const nota = notaDe(i);
                const naos = i.respostas.filter((r) => r.resposta === "nao").length;
                return (
                  <li key={i.id}>
                    <Link
                      href={`/governanca/inspecao/${i.id}`}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">{i.checklist}</p>
                        <p className="truncate text-xs text-slate-500">
                          {[i.local, i.colaborador, equipe && i.aplicador && `por ${i.aplicador}`].filter(Boolean).join(" · ")}
                        </p>
                        <p className="text-xs text-slate-400">
                          {quando(i.finalizadaEm ?? i.criadoEm)}
                          {i.finalizadaEm && ` · durou ${formatarDuracao(duracaoMinutos(i.criadoEm, i.finalizadaEm))}`}
                          {naos > 0 && <span className="font-semibold text-red-600"> · {naos} “Não”</span>}
                        </p>
                      </div>
                      {nota !== null && (
                        <span className={`shrink-0 text-lg font-bold ${corNota(nota)}`} title="Nota">
                          {nota}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
              {finalizadasHoje.length > 15 && (
                <li className="text-center text-xs text-slate-500">
                  e mais {finalizadasHoje.length - 15}…
                </li>
              )}
            </ul>
          )}
        </section>
      </div>
    </GovernancaShell>
  );
}

/** Cartão de número do painel, com a comparação com ontem embaixo. */
function Cartao({
  titulo,
  valor,
  cor = "text-slate-800",
  comparacao,
  ontem,
  rodape,
  rodapeAlerta,
  href,
}: {
  titulo: string;
  valor: number | string;
  cor?: string;
  comparacao?: Comparacao;
  ontem?: number | string;
  rodape?: string;
  rodapeAlerta?: boolean;
  href?: string;
}) {
  const corTom =
    comparacao?.tom === "bom" ? "text-emerald-600" : comparacao?.tom === "ruim" ? "text-red-600" : "text-slate-500";
  const conteudo = (
    <>
      <p className="text-xs text-slate-500">{titulo}</p>
      <p className={`mt-1 text-3xl font-bold ${cor}`}>{valor}</p>
      {comparacao ? (
        <p className={`mt-1 text-[11px] font-medium ${corTom}`}>
          {comparacao.texto}
          {ontem !== undefined && comparacao.texto !== "igual a ontem" && (
            <span className="font-normal text-slate-400"> · ontem: {ontem}</span>
          )}
        </p>
      ) : (
        rodape && (
          <p className={`mt-1 text-[11px] ${rodapeAlerta ? "font-semibold text-red-600" : "text-slate-400"}`}>{rodape}</p>
        )
      )}
    </>
  );
  const cls = "min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
  return href ? (
    <a href={href} className={`${cls} block transition hover:border-brand-300`}>
      {conteudo}
    </a>
  ) : (
    <div className={cls}>{conteudo}</div>
  );
}
