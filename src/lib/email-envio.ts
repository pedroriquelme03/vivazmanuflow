/**
 * Envio de e-mail pelo Resend (https://resend.com), pela API deles.
 * Configuração nas variáveis de ambiente (Vercel e .env.local):
 *   RESEND_API_KEY     chave da API (começa com "re_"; nunca no código)
 *   EMAIL_REMETENTE    quem envia, num domínio verificado no Resend,
 *                      ex.: "Checklist Vivaz <checklist@vivazcataratas.com.br>"
 */

const API = "https://api.resend.com/emails";
/** Limite do Resend por envio. */
const MAX_PARA = 50;

function config() {
  const chave = process.env.RESEND_API_KEY;
  const remetente = process.env.EMAIL_REMETENTE;
  if (!chave || !remetente) return null;
  return { chave, remetente };
}

/** O e-mail do sistema está configurado? */
export function emailConfigurado() {
  return config() !== null;
}

export async function enviarEmail(msg: {
  para: string[];
  assunto: string;
  texto: string;
  html: string;
  /** Evita mandar o mesmo e-mail duas vezes se a chamada repetir (vale 24 h no Resend). */
  idUnico?: string;
}) {
  const c = config();
  if (!c) throw new Error("O e-mail do sistema ainda não foi configurado.");
  if (!msg.para.length) throw new Error("Sem destinatário.");
  if (msg.para.length > MAX_PARA) throw new Error(`No máximo ${MAX_PARA} destinatários por e-mail.`);

  const resposta = await fetch(API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.chave}`,
      "Content-Type": "application/json",
      ...(msg.idUnico ? { "Idempotency-Key": msg.idUnico } : {}),
    },
    body: JSON.stringify({
      from: c.remetente,
      to: msg.para,
      subject: msg.assunto,
      text: msg.texto,
      html: msg.html,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) {
    // O Resend devolve { message } explicando (domínio não verificado, chave errada, limite do dia...).
    const corpo = (await resposta.json().catch(() => null)) as { message?: string } | null;
    throw new Error(`Resend recusou (${resposta.status}): ${corpo?.message ?? resposta.statusText}`);
  }
  return (await resposta.json()) as { id: string };
}
