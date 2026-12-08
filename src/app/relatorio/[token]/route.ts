import { linkRelatorioValido, tokenValido } from "@/lib/checklist-relatorio-dados";
import { carregarRelatorio } from "@/lib/checklist-relatorio-servidor";
import { montarHtmlChecklist } from "@/lib/checklist-relatorio-pdf";
import { agoraSp, escHtml } from "@/lib/relatorio-exportar";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CABECALHOS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
};

function aviso(texto: string, status: number) {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Relatório</title></head>
<body style="font-family:Arial,sans-serif;max-width:480px;margin:48px auto;padding:0 16px;color:#333;text-align:center">
<p style="font-size:12px;text-transform:uppercase;letter-spacing:.05em">Vivaz Cataratas Resort · ManuFlow</p>
<p style="font-size:16px">${escHtml(texto)}</p></body></html>`;
  return new Response(html, { status, headers: CABECALHOS });
}

/**
 * Relatório do checklist pelo link enviado por e-mail ou WhatsApp, sem login.
 * O código é secreto (não dá para adivinhar) e o link vale 30 dias.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!tokenValido(token)) return aviso("Link de relatório inválido.", 404);

  try {
    const dados = await carregarRelatorio(createServiceClient(), { token });
    if (!dados) return aviso("Relatório não encontrado. Ele pode ter sido excluído.", 404);
    if (!linkRelatorioValido(dados.inspecao)) {
      return aviso("Este link expirou. Peça um novo relatório a quem aplicou o checklist.", 410);
    }
    return new Response(montarHtmlChecklist(dados.relatorio, agoraSp(), false), { headers: CABECALHOS });
  } catch (e) {
    console.error("Falha ao abrir o relatório pelo link", e);
    return aviso("Não deu para abrir o relatório agora. Tente de novo em instantes.", 500);
  }
}
