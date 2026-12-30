import { cronAutorizado } from "@/lib/cron-autorizado";
import { enviarRondaDiaria } from "@/lib/ronda-diaria-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Todo dia às 8h (11h UTC, vercel.json): avisa por e-mail se a ronda da noite foi feita. */
export async function GET(request: Request) {
  if (!cronAutorizado(request.headers.get("authorization"))) {
    return Response.json({ ok: false }, { status: 401 });
  }
  try {
    return Response.json({ ok: true, ...(await enviarRondaDiaria()) });
  } catch (e) {
    console.error("Falha no e-mail diário da ronda", e);
    return Response.json({ ok: false, erro: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
