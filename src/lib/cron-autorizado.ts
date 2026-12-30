import { timingSafeEqual } from "node:crypto";

/** A Vercel chama os agendamentos (vercel.json) com "Authorization: Bearer <CRON_SECRET>". */
export function cronAutorizado(cabecalho: string | null) {
  const segredo = process.env.CRON_SECRET;
  if (!cabecalho || !segredo) return false;
  const a = Buffer.from(cabecalho);
  const b = Buffer.from(`Bearer ${segredo}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
