"use server";

import { revalidatePath } from "next/cache";
import { getPerfil } from "@/lib/auth";
import { papelGovernanca } from "@/lib/governanca";
import { mensagemRelatorio, urlRelatorio } from "@/lib/checklist-relatorio-dados";
import { MAX_EMAILS, destinatariosAutomaticos, emailRelatorio, lerEmails } from "@/lib/checklist-relatorio-email";
import { carregarRelatorio } from "@/lib/checklist-relatorio-servidor";
import { emailConfigurado, enviarEmail } from "@/lib/email-envio";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { urlDoSite } from "@/lib/url-site";

type Resultado = { ok: boolean; mensagem: string };

/**
 * A pessoa logada enxerga esse checklist finalizado? (as regras de acesso do
 * banco decidem: o cliente dela só vê o que pode ver).
 */
async function podeVer(inspecaoId: string) {
  const perfil = await getPerfil();
  if (!perfil || !papelGovernanca(perfil.role, perfil.governanca_papel, perfil.ambientes)) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("gov_inspecoes")
    .select("id")
    .eq("id", inspecaoId)
    .eq("status", "finalizada")
    .maybeSingle();
  return Boolean(data);
}

function textoErro(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.slice(0, 300);
}

/**
 * Envio automático ao finalizar: manda para os e-mails cadastrados no modelo (e,
 * se o modelo pedir, para quem aplicou), uma vez só por checklist. Sem ninguém
 * para receber, não faz nada.
 */
export async function enviarRelatorioAutomatico(inspecaoId: string): Promise<Resultado & { para?: string[] }> {
  if (!(await podeVer(inspecaoId))) return { ok: false, mensagem: "Sem acesso a este checklist." };
  const servico = createServiceClient();
  let dados: Awaited<ReturnType<typeof carregarRelatorio>>;
  try {
    dados = await carregarRelatorio(servico, { id: inspecaoId });
  } catch (e) {
    // Ex.: o SQL do envio ainda não rodou. Finalizar não pode depender disso: só registra.
    console.error("Envio automático do relatório: não deu para ler o checklist", e);
    return { ok: true, mensagem: "" };
  }
  if (!dados) return { ok: false, mensagem: "Checklist não encontrado." };

  const para = destinatariosAutomaticos(dados.inspecao.gov_processos, dados.inspecao.usuarios?.email);
  if (!para.length) return { ok: true, mensagem: "Este checklist não envia o relatório por e-mail." };
  if (!emailConfigurado()) {
    await servico
      .from("gov_inspecoes")
      .update({ relatorio_envio_erro: "O e-mail do sistema ainda não foi configurado." })
      .eq("id", inspecaoId);
    return { ok: false, mensagem: "O e-mail do sistema ainda não foi configurado; o relatório não foi enviado." };
  }

  // Marca antes de enviar: se a tela chamar duas vezes, só a primeira envia.
  const { data: marcado } = await servico
    .from("gov_inspecoes")
    .update({ relatorio_enviado_em: new Date().toISOString(), relatorio_envio_erro: null })
    .eq("id", inspecaoId)
    .is("relatorio_enviado_em", null)
    .select("id");
  if (!marcado?.length) return { ok: true, mensagem: "O relatório já tinha sido enviado.", para };

  try {
    const link = urlRelatorio(await urlDoSite(), dados.inspecao.relatorio_token);
    await enviarEmail({ para, ...emailRelatorio(dados.relatorio, dados.resumo, link), idUnico: `relatorio-auto-${inspecaoId}` });
    return { ok: true, mensagem: `Relatório enviado para ${para.join(", ")}.`, para };
  } catch (e) {
    console.error("Falha no envio automático do relatório", e);
    await servico
      .from("gov_inspecoes")
      .update({ relatorio_enviado_em: null, relatorio_envio_erro: textoErro(e) })
      .eq("id", inspecaoId);
    return { ok: false, mensagem: "Não deu para enviar o relatório por e-mail agora." };
  } finally {
    revalidatePath(`/governanca/inspecao/${inspecaoId}`);
  }
}

/** "Enviar por e-mail": a pessoa escolhe para quem mandar o relatório. */
export async function enviarRelatorioPara(inspecaoId: string, emails: string): Promise<Resultado> {
  const { validos, invalidos } = lerEmails(emails);
  if (invalidos.length) return { ok: false, mensagem: `E-mail inválido: ${invalidos.join(", ")}` };
  if (!validos.length) return { ok: false, mensagem: "Digite pelo menos um e-mail." };
  if (validos.length > MAX_EMAILS) return { ok: false, mensagem: `No máximo ${MAX_EMAILS} e-mails por vez.` };
  if (!(await podeVer(inspecaoId))) return { ok: false, mensagem: "Sem acesso a este checklist." };
  if (!emailConfigurado()) return { ok: false, mensagem: "O e-mail do sistema ainda não foi configurado." };

  try {
    const dados = await carregarRelatorio(createServiceClient(), { id: inspecaoId });
    if (!dados) return { ok: false, mensagem: "Checklist não encontrado." };
    const link = urlRelatorio(await urlDoSite(), dados.inspecao.relatorio_token);
    await enviarEmail({ para: validos, ...emailRelatorio(dados.relatorio, dados.resumo, link) });
    return { ok: true, mensagem: `Enviado para ${validos.join(", ")}.` };
  } catch (e) {
    console.error("Falha ao enviar o relatório por e-mail", e);
    return { ok: false, mensagem: "Não deu para enviar agora. Tente de novo em instantes." };
  }
}

/** Link e mensagem para compartilhar (tela de fim do checklist, que não tem o código). */
export async function dadosParaCompartilhar(
  inspecaoId: string,
): Promise<{ link: string; mensagem: string; emails: string[] } | null> {
  if (!(await podeVer(inspecaoId))) return null;
  const dados = await carregarRelatorio(createServiceClient(), { id: inspecaoId }).catch((e) => {
    console.error("Compartilhar relatório: não deu para ler o checklist", e);
    return null;
  });
  if (!dados) return null;
  const link = urlRelatorio(await urlDoSite(), dados.inspecao.relatorio_token);
  const r = dados.relatorio;
  return {
    link,
    mensagem: mensagemRelatorio(
      { checklist: r.checklist, local: r.local, data: r.dataReferencia, percentual: dados.resumo.percentual },
      link,
    ),
    emails: lerEmails(dados.inspecao.gov_processos?.emails_relatorio ?? []).validos,
  };
}
