/**
 * Envio de e-mail pelo servidor de e-mail da Vivaz (SMTP).
 * Configuração nas variáveis de ambiente (Vercel e .env.local):
 *   SMTP_HOST       mail.vivazcataratas.com.br
 *   SMTP_PORTA      465 (SSL)
 *   SMTP_USUARIO    e-mail que envia, ex.: checklist@vivazcataratas.com.br
 *   SMTP_SENHA      senha desse e-mail (nunca no código)
 *   SMTP_NOME       nome que aparece como remetente (opcional)
 */
import nodemailer from "nodemailer";

function config() {
  const host = process.env.SMTP_HOST;
  const usuario = process.env.SMTP_USUARIO;
  const senha = process.env.SMTP_SENHA;
  if (!host || !usuario || !senha) return null;
  const porta = Number(process.env.SMTP_PORTA ?? 465);
  return { host, porta, usuario, senha, nome: process.env.SMTP_NOME || "Checklist Vivaz" };
}

/** O e-mail do sistema está configurado? */
export function emailConfigurado() {
  return config() !== null;
}

export async function enviarEmail(msg: { para: string[]; assunto: string; texto: string; html: string }) {
  const c = config();
  if (!c) throw new Error("O e-mail do sistema ainda não foi configurado.");
  const transporte = nodemailer.createTransport({
    host: c.host,
    port: c.porta,
    // 465 é SSL direto; 587 começa sem e sobe para TLS.
    secure: c.porta === 465,
    auth: { user: c.usuario, pass: c.senha },
    connectionTimeout: 15_000,
    socketTimeout: 20_000,
  });
  await transporte.sendMail({
    from: { name: c.nome, address: c.usuario },
    to: msg.para,
    subject: msg.assunto,
    text: msg.texto,
    html: msg.html,
  });
}
