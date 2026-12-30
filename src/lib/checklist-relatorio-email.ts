/**
 * Texto do e-mail do relatório do checklist e leitura da lista de e-mails
 * digitada pela pessoa (separados por vírgula, ponto e vírgula, espaço ou linha).
 */
import { DIAS_LINK_RELATORIO } from "@/lib/checklist-relatorio-dados";
import type { RelatorioChecklist, ResumoChecklist } from "@/lib/checklist-relatorio-pdf";
import { escHtml } from "@/lib/relatorio-exportar";

/** No máximo tantos destinatários por envio (evita colar uma lista enorme por engano). */
export const MAX_EMAILS = 10;

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** Lista limpa (minúsculas, sem repetidos) e o que não parece e-mail. */
export function lerEmails(texto: string | readonly string[]) {
  const partes = (typeof texto === "string" ? texto.split(/[\s,;]+/) : texto.flatMap((t) => t.split(/[\s,;]+/)))
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const validos = [...new Set(partes.filter((p) => EMAIL.test(p)))];
  const invalidos = partes.filter((p) => !EMAIL.test(p));
  return { validos, invalidos };
}

/**
 * A Ronda Operacional (e a cópia dela) não manda o relatório na hora: quem está na lista
 * recebe um e-mail só, às 8h, dizendo se a ronda da noite foi feita (ronda-diaria.ts).
 */
export function recebeAsOito(nomeChecklist: string | null | undefined) {
  return /ronda operacional/i.test(nomeChecklist ?? "");
}

/**
 * Quem recebe o relatório sozinho ao finalizar: os e-mails do modelo e, se o modelo
 * pedir, quem aplicou (e-mail do cadastro da pessoa). Sem repetidos.
 */
export function destinatariosAutomaticos(
  processo: { nome?: string | null; emails_relatorio?: string[] | null; copia_aplicador?: boolean | null } | null,
  emailAplicador: string | null | undefined,
) {
  const lista = recebeAsOito(processo?.nome) ? [] : [...(processo?.emails_relatorio ?? [])];
  if (processo?.copia_aplicador && emailAplicador) lista.push(emailAplicador);
  return lerEmails(lista).validos;
}

function pct(v: number | null) {
  return v === null ? "—" : `${v}%`;
}

export function emailRelatorio(r: RelatorioChecklist, resumo: ResumoChecklist, link: string) {
  const titulo = `${r.checklist}${r.local ? ` · ${r.local}` : ""}`;
  const assunto = `Relatório do checklist: ${titulo} (${r.dataReferencia})`;
  const linhas = [
    ["Checklist", r.checklist],
    ["Local", r.local],
    ["Identificação", r.identificacao],
    ["Colaborador avaliado", r.colaborador],
    ["Responsável pela aplicação", r.aplicador],
    ["Data", r.dataReferencia],
    ["Finalizado em", r.fim],
  ].filter((l): l is [string, string] => Boolean(l[1]));
  const numeros: [string, string][] = [
    ["Itens avaliados", String(resumo.avaliados)],
    ["Aprovados", String(resumo.aprovados)],
    ["Reprovados", String(resumo.reprovados)],
    ["Aprovação geral", pct(resumo.percentual)],
  ];
  const areas = resumo.areas.filter((a) => a.percentual !== null);

  const texto = [
    assunto,
    "",
    ...linhas.map(([k, v]) => `${k}: ${v}`),
    "",
    ...numeros.map(([k, v]) => `${k}: ${v}`),
    ...(areas.length
      ? ["", "Resultado por área:", ...areas.map((a) => `- ${a.area}: ${pct(a.percentual)} (${a.aprovada ? "aprovada" : "reprovada"})`)]
      : []),
    "",
    `Relatório completo com as fotos (baixe o PDF por lá): ${link}`,
    `O link vale ${DIAS_LINK_RELATORIO} dias.`,
  ].join("\n");

  const td = 'style="padding:4px 8px;border-bottom:1px solid #eee"';
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222;max-width:600px">
<p style="font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#666;margin:0">Vivaz Cataratas Resort · ManuFlow</p>
<h2 style="margin:4px 0 12px;font-size:18px">${escHtml(titulo)}</h2>
<table style="border-collapse:collapse;margin-bottom:12px">${linhas
    .map(([k, v]) => `<tr><td ${td}><span style="color:#666">${escHtml(k)}</span></td><td ${td}><b>${escHtml(v)}</b></td></tr>`)
    .join("")}</table>
<table style="border-collapse:collapse;margin-bottom:12px">${numeros
    .map(([k, v]) => `<tr><td ${td}>${escHtml(k)}</td><td ${td} align="right"><b>${escHtml(v)}</b></td></tr>`)
    .join("")}</table>
${
  areas.length
    ? `<p style="margin:12px 0 4px"><b>Resultado por área</b></p><table style="border-collapse:collapse;margin-bottom:12px">${areas
        .map(
          (a) =>
            `<tr><td ${td}>${escHtml(a.area)}</td><td ${td} align="right">${pct(a.percentual)}</td><td ${td} style="padding:4px 8px;border-bottom:1px solid #eee;color:${a.aprovada ? "#047857" : "#b91c1c"}"><b>${a.aprovada ? "Aprovada" : "Reprovada"}</b></td></tr>`,
        )
        .join("")}</table>`
    : ""
}
<p style="margin:20px 0"><a href="${escHtml(link)}" style="background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">Abrir relatório completo</a></p>
<p style="font-size:12px;color:#666">No relatório estão todos os itens e as fotos; de lá dá para baixar o PDF. O link vale ${DIAS_LINK_RELATORIO} dias.</p>
</div>`;

  return { assunto, texto, html };
}
