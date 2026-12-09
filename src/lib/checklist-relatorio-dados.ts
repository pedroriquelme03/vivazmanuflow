/**
 * Monta os dados do relatório do checklist (RelatorioChecklist) a partir do que
 * vem do banco. Usado pela tela do checklist, pelo link sem login e pelo e-mail.
 */
import { tipoAnexo } from "@/lib/checklist-anexo";
import { duracaoMinutos, formatarDataCurta } from "@/lib/checklist-inspecao";
import type { RelatorioChecklist } from "@/lib/checklist-relatorio-pdf";
import { agruparPorSecao, formatarDuracao, formatarValor } from "@/lib/governanca";
import { fmtDataHora } from "@/lib/relatorio-exportar";

/** Colunas que o relatório lê (o mesmo select serve para a tela e para o link). */
export const SELECT_INSPECAO_RELATORIO =
  "id, status, criado_em, finalizada_em, data_referencia, identificacao, tipo, relatorio_token, gov_acomodacoes(numero, tipo), gov_camareiras(nome), usuarios(nome, email), gov_processos(nome, emails_relatorio, copia_aplicador)";
export const SELECT_RESPOSTAS_RELATORIO = "*, gov_planos_acao(*)";

/** O link do relatório vale este tanto de dias depois da finalização. */
export const DIAS_LINK_RELATORIO = 30;

type InspecaoDados = {
  criado_em: string;
  finalizada_em: string | null;
  data_referencia: string;
  identificacao: string | null;
  gov_acomodacoes: { numero: string; tipo: string } | null;
  gov_camareiras: { nome: string } | null;
  usuarios: { nome: string } | null;
  gov_processos: { nome: string } | null;
};

type PlanoDados = { o_que_fazer: string; fotos: string[] | null };

type RespostaDados<P extends PlanoDados> = {
  secao_nome: string;
  secao_ordem: number;
  pergunta_ordem: number;
  pergunta_grupo: string | null;
  pergunta_texto: string;
  pergunta_tipo: string;
  pergunta_peso?: number | string | null;
  resposta: string | null;
  valor: string | null;
  comentario: string | null;
  anexo_url: string | null;
  gov_planos_acao: P[];
};

/** "UH 101" ou o nome da área; null quando o checklist não tem local. */
export function localDaInspecao(insp: Pick<InspecaoDados, "gov_acomodacoes">) {
  const a = insp.gov_acomodacoes;
  return a ? `${a.tipo === "area" ? "" : "UH "}${a.numero}` : null;
}

export function montarRelatorioChecklist<P extends PlanoDados>(
  insp: InspecaoDados,
  respostas: readonly RespostaDados<P>[],
  /** Texto do chamado aberto, ex.: "Manutenção: trocar lâmpada". */
  textoChamado: (plano: P) => string,
): RelatorioChecklist {
  const duracao = duracaoMinutos(insp.criado_em, insp.finalizada_em);
  const grupos = agruparPorSecao([...respostas]);
  return {
    checklist: insp.gov_processos?.nome ?? "Checklist",
    local: localDaInspecao(insp),
    identificacao: insp.identificacao ?? null,
    colaborador: insp.gov_camareiras?.nome ?? null,
    aplicador: insp.usuarios?.nome ?? "—",
    dataReferencia: formatarDataCurta(insp.data_referencia),
    inicio: fmtDataHora(insp.criado_em),
    fim: insp.finalizada_em ? fmtDataHora(insp.finalizada_em) : null,
    duracao: duracao !== null ? formatarDuracao(duracao) : null,
    itens: grupos.flatMap((g) =>
      g.itens.map((r) => {
        const foto = r.anexo_url && tipoAnexo(r.anexo_url) === "foto" ? r.anexo_url : null;
        return {
          area: g.nome,
          grupo: r.pergunta_grupo ?? null,
          pergunta: r.pergunta_texto,
          resposta: r.resposta,
          peso: Number(r.pergunta_peso ?? 1),
          valor: r.pergunta_tipo !== "sim_nao" && r.resposta !== "na" ? formatarValor(r.pergunta_tipo, r.valor) : null,
          comentario: r.comentario ?? null,
          imagens: [...(foto ? [foto] : []), ...r.gov_planos_acao.flatMap((p) => p.fotos ?? [])],
          anexos: r.anexo_url && !foto ? [r.anexo_url] : [],
          chamados: r.gov_planos_acao.map(textoChamado),
        };
      }),
    ),
  };
}

/** O link ainda vale? Só checklist finalizado, até 30 dias depois. */
export function linkRelatorioValido(
  insp: { status: string; finalizada_em: string | null },
  agora = new Date(),
) {
  if (insp.status !== "finalizada" || !insp.finalizada_em) return false;
  const limite = new Date(insp.finalizada_em).getTime() + DIAS_LINK_RELATORIO * 86_400_000;
  return agora.getTime() <= limite;
}

/** Endereço do relatório sem login. */
export function urlRelatorio(base: string, token: string) {
  return `${base.replace(/\/$/, "")}/relatorio/${token}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function tokenValido(token: string) {
  return UUID.test(token);
}

/** Texto da mensagem (WhatsApp / e-mail) com o resumo e o link. */
export function mensagemRelatorio(r: { checklist: string; local: string | null; data: string; percentual: number | null }, link: string) {
  const titulo = `${r.checklist}${r.local ? ` · ${r.local}` : ""}`;
  const nota = r.percentual !== null ? `\nAprovação geral: ${r.percentual}%` : "";
  return `Relatório do checklist: ${titulo}\nData: ${r.data}${nota}\n\n${link}\n\n(O link vale ${DIAS_LINK_RELATORIO} dias.)`;
}
