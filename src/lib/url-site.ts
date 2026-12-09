import { headers } from "next/headers";
import { URL_LOGIN_VIVAZ } from "@/lib/email-acesso";

/**
 * Endereço do site que a pessoa está usando (produção, prévia da Vercel ou
 * localhost), para montar links. Sem cabeçalho, usa o de produção.
 */
export async function urlDoSite() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return URL_LOGIN_VIVAZ.replace(/\/$/, "");
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
