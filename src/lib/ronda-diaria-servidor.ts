/** Só no servidor: confere a ronda da noite anterior e manda o e-mail das 8h. */
import { urlRelatorio } from "@/lib/checklist-relatorio-dados";
import { lerEmails } from "@/lib/checklist-relatorio-email";
import { carregarRelatorio } from "@/lib/checklist-relatorio-servidor";
import { URL_LOGIN_VIVAZ } from "@/lib/email-acesso";
import { enviarEmail } from "@/lib/email-envio";
import {
  classificarRondas,
  emailRonda,
  noiteAnterior,
  noiteDaRonda,
  type RondaAtrasada,
  type RondaLinha,
  type SituacaoRonda,
} from "@/lib/ronda-diaria";
import { createServiceClient } from "@/lib/supabase/service";

/** Vale para a "RONDA OPERACIONAL" e a cópia "SUPERVISÃO NOTURNA - RONDA OPERACIONAL". */
const NOME_CHECKLIST = "%ronda operacional%";

/**
 * Qualquer falha ao ler o banco vira erro: nunca manda "não foi feita" sem ter certeza.
 * Quem recebe fica na variável RONDA_EMAILS (separados por vírgula), fora do código.
 */
export async function enviarRondaDiaria(agora = new Date()) {
  const { validos: para, invalidos } = lerEmails(process.env.RONDA_EMAILS ?? "");
  if (invalidos.length) throw new Error("RONDA_EMAILS tem e-mail inválido.");
  if (!para.length) throw new Error("RONDA_EMAILS não configurada.");

  const servico = createServiceClient();
  const noite = noiteAnterior(agora);

  const { data: processos, error: eProc } = await servico.from("gov_processos").select("id").ilike("nome", NOME_CHECKLIST);
  if (eProc) throw eProc;
  if (!processos.length) throw new Error("Checklist da Ronda Operacional não encontrado (mudou de nome?).");

  const { data, error } = await servico
    .from("gov_inspecoes")
    .select("id, status, criado_em, finalizada_em, usuarios(nome)")
    .in("processo_id", processos.map((p) => p.id))
    .lt("criado_em", noite.corte.toISOString())
    .order("criado_em", { ascending: false })
    .limit(200);
  if (error) throw error;
  const rondas: RondaLinha[] = data.map((i) => ({
    id: i.id,
    status: i.status,
    criado_em: i.criado_em,
    finalizada_em: i.finalizada_em,
    quem: i.usuarios?.nome ?? "Alguém da equipe",
  }));

  const relatorioDe = async (r: RondaLinha) => {
    const dados = await carregarRelatorio(servico, { id: r.id });
    if (!dados) throw new Error(`Ronda ${r.id} não encontrada.`);
    return { ...dados, link: urlRelatorio(URL_LOGIN_VIVAZ, dados.inspecao.relatorio_token) };
  };

  const { feita, comecada, atrasadas } = classificarRondas(rondas, noite);
  let situacao: SituacaoRonda;
  if (feita) {
    const { relatorio, resumo, link } = await relatorioDe(feita);
    situacao = { tipo: "feita", quem: feita.quem, inicio: feita.criado_em, fim: feita.finalizada_em!, relatorio, resumo, link };
  } else if (comecada) {
    situacao = { tipo: "comecada", quem: comecada.quem, inicio: comecada.criado_em };
  } else {
    const ultima = rondas.find((r) => r.status === "finalizada");
    situacao = { tipo: "nao_feita", ultima: ultima ? { dia: noiteDaRonda(ultima.criado_em), quem: ultima.quem } : null };
  }

  const comAtraso: RondaAtrasada[] = [];
  for (const r of atrasadas) {
    comAtraso.push({ dia: noiteDaRonda(r.criado_em), quem: r.quem, link: (await relatorioDe(r)).link });
  }

  // idUnico: se o agendamento repetir no mesmo dia, o Resend não manda duas vezes.
  await enviarEmail({ para, ...emailRonda(noite.dia, situacao, comAtraso), idUnico: `ronda-diaria-${noite.dia}` });
  return { dia: noite.dia, situacao: situacao.tipo, atrasadas: comAtraso.length };
}
