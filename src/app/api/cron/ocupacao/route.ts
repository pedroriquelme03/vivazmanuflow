import { cronAutorizado } from "@/lib/cron-autorizado";
import { sincronizarOcupacao } from "@/lib/ocupacao-sincronizar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Busca a ocupação do painel operacional. A Vercel chama às 13h e às 17h
 * (vercel.json) mandando "Authorization: Bearer <CRON_SECRET>". São duas
 * chamadas por dia: não pesa nada no sistema.
 */
export async function GET(request: Request) {
  if (!cronAutorizado(request.headers.get("authorization"))) {
    return Response.json({ ok: false }, { status: 401 });
  }
  try {
    const { dias } = await sincronizarOcupacao();
    return Response.json({ ok: true, dias: dias.map((d) => ({ data: d.data, adultos: d.adultos, criancas: d.criancas })) });
  } catch (e) {
    console.error("Falha ao buscar a ocupação do painel operacional", e);
    return Response.json({ ok: false, erro: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
