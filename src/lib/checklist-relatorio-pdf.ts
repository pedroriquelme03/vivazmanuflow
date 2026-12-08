/**
 * Relatório em PDF de um checklist aplicado (finalizado): identificação,
 * resultado de cada item com as imagens, contagem de itens, resultado por área
 * e percentual geral. O PDF sai da impressão do navegador ("Salvar como PDF"),
 * como os outros relatórios (src/lib/relatorio-exportar.ts).
 */
import { notaPonderada } from "@/lib/checklist-regras";
import { escHtml } from "@/lib/relatorio-exportar";

/** Área aprovada quando o percentual dela chega a este valor (o mesmo verde da nota). */
export const META_APROVACAO_AREA = 90;

export type ItemRelatorio = {
  area: string;
  /** Subgrupo dentro da área, quando o checklist tem. */
  grupo: string | null;
  pergunta: string;
  /** "sim", "nao", "na" ou null (itens que não são Sim/Não). */
  resposta: string | null;
  peso: number;
  /** Texto já formatado para itens que não são Sim/Não (data, número, lista...). */
  valor: string | null;
  comentario: string | null;
  /** Fotos registradas no item e nos chamados abertos a partir dele. */
  imagens: string[];
  /** Outros anexos (vídeo, documento), mostrados como link. */
  anexos: string[];
  chamados: string[];
};

export type RelatorioChecklist = {
  checklist: string;
  local: string | null;
  identificacao: string | null;
  colaborador: string | null;
  aplicador: string;
  dataReferencia: string;
  inicio: string;
  fim: string | null;
  duracao: string | null;
  /** Áreas na ordem do checklist; itens já na ordem certa dentro de cada uma. */
  itens: ItemRelatorio[];
};

export type ResultadoArea = {
  area: string;
  avaliados: number;
  aprovados: number;
  reprovados: number;
  naoSeAplica: number;
  /** Percentual com o peso de cada item; null quando a área não tem item avaliado. */
  percentual: number | null;
  aprovada: boolean | null;
};

export type ResumoChecklist = {
  avaliados: number;
  aprovados: number;
  reprovados: number;
  naoSeAplica: number;
  percentual: number | null;
  areas: ResultadoArea[];
};

function contar(itens: readonly ItemRelatorio[]) {
  const aprovados = itens.filter((i) => i.resposta === "sim").length;
  const reprovados = itens.filter((i) => i.resposta === "nao").length;
  return {
    avaliados: aprovados + reprovados,
    aprovados,
    reprovados,
    naoSeAplica: itens.filter((i) => i.resposta === "na").length,
    // Mesma conta da "Nota da vistoria" da tela: Sim/Não com o peso de cada item.
    percentual: notaPonderada(itens.map((i) => ({ resposta: i.resposta, peso: i.peso }))),
  };
}

/** Contagens e percentuais do checklist inteiro e de cada área. */
export function resumirChecklist(itens: readonly ItemRelatorio[]): ResumoChecklist {
  const porArea = new Map<string, ItemRelatorio[]>();
  for (const i of itens) {
    if (!porArea.has(i.area)) porArea.set(i.area, []);
    porArea.get(i.area)!.push(i);
  }
  const areas = [...porArea.entries()].map(([area, lista]) => {
    const c = contar(lista);
    return { area, ...c, aprovada: c.percentual === null ? null : c.percentual >= META_APROVACAO_AREA };
  });
  return { ...contar(itens), areas };
}

function pct(v: number | null) {
  return v === null ? "—" : `${v}%`;
}

function rotuloResposta(i: ItemRelatorio) {
  if (i.resposta === "sim") return { texto: "Aprovado", cls: "ok" };
  if (i.resposta === "nao") return { texto: "Reprovado", cls: "falha" };
  if (i.resposta === "na") return { texto: "Não se aplica", cls: "neutro" };
  if (i.valor !== null) return { texto: i.valor, cls: "valor" };
  return { texto: "Sem resposta", cls: "neutro" };
}

function itemHtml(i: ItemRelatorio) {
  const r = rotuloResposta(i);
  const extras = [
    i.comentario ? `<p class="obs">${escHtml(i.comentario)}</p>` : "",
    ...i.chamados.map((c) => `<p class="obs">Chamado aberto: ${escHtml(c)}</p>`),
    i.anexos.length
      ? `<p class="obs">Anexos: ${i.anexos.map((u) => `<a href="${escHtml(u)}">${escHtml(decodeURIComponent(u.split("/").pop() ?? u))}</a>`).join(", ")}</p>`
      : "",
    i.imagens.length
      ? `<div class="fotos">${i.imagens.map((u) => `<img src="${escHtml(u)}" alt="" />`).join("")}</div>`
      : "",
  ].join("");
  return `<div class="item"><div class="linha"><span class="pergunta">${escHtml(i.pergunta)}</span><span class="res ${r.cls}">${escHtml(r.texto)}</span></div>${extras}</div>`;
}

/** HTML do relatório, pronto para imprimir em A4. */
export function montarHtmlChecklist(
  r: RelatorioChecklist,
  geradoEm: string,
  /** true: abre já na impressão (botão do sistema). false: página com botão "Baixar PDF" (link sem login). */
  imprimirAoAbrir = true,
): string {
  const resumo = resumirChecklist(r.itens);
  const ident: [string, string | null][] = [
    ["Checklist", r.checklist],
    ["Local", r.local],
    ["Identificação", r.identificacao],
    ["Colaborador avaliado", r.colaborador],
    ["Responsável pela aplicação", r.aplicador],
    ["Data do checklist", r.dataReferencia],
    ["Início", r.inicio],
    ["Fim", r.fim],
    ["Duração", r.duracao],
  ];
  const identHtml = ident
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd></div>`)
    .join("");

  const areasHtml = resumo.areas
    .map(
      (a) =>
        `<tr><td>${escHtml(a.area)}</td><td class="num">${a.avaliados}</td><td class="num">${a.aprovados}</td><td class="num">${a.reprovados}</td><td class="num">${pct(a.percentual)}</td><td class="${a.aprovada === null ? "" : a.aprovada ? "ok" : "falha"}">${a.aprovada === null ? "—" : a.aprovada ? "Aprovada" : "Reprovada"}</td></tr>`,
    )
    .join("");

  const detalhe = resumo.areas
    .map((a) => {
      const itens = r.itens.filter((i) => i.area === a.area);
      let grupoAtual: string | null = null;
      const corpo = itens
        .map((i) => {
          const titulo = i.grupo && i.grupo !== grupoAtual ? `<p class="grupo">${escHtml(i.grupo)}</p>` : "";
          grupoAtual = i.grupo;
          return titulo + itemHtml(i);
        })
        .join("");
      return `<section><h2>${escHtml(a.area)} <span class="pct">${pct(a.percentual)}</span></h2>${corpo}</section>`;
    })
    .join("");

  const titulo = `${r.checklist}${r.local ? ` · ${r.local}` : ""}`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex, nofollow" />
<title>${escHtml(titulo)}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111; margin: 0; }
  header { border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 10px; }
  .empresa { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; }
  h1 { font-size: 16px; margin: 2px 0; }
  h2 { font-size: 12px; margin: 16px 0 6px; text-transform: uppercase; border-bottom: 1px solid #999; padding-bottom: 2px; page-break-after: avoid; }
  h2 .pct { float: right; }
  dl { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; margin: 0; }
  dt { font-size: 9px; color: #555; text-transform: uppercase; }
  dd { margin: 0; font-weight: bold; }
  .numeros { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 12px 0; }
  .numeros div { border: 1px solid #000; padding: 6px; text-align: center; }
  .numeros b { display: block; font-size: 18px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #000; padding: 3px 5px; text-align: left; }
  thead th { background: #e5e5e5; }
  tr { page-break-inside: avoid; }
  .num { text-align: right; white-space: nowrap; }
  .item { border-bottom: 1px solid #ddd; padding: 4px 0; page-break-inside: avoid; }
  .linha { display: flex; justify-content: space-between; gap: 12px; }
  .pergunta { flex: 1; }
  .res { font-weight: bold; white-space: pre-line; text-align: right; max-width: 45%; }
  .ok { color: #047857; font-weight: bold; }
  .falha { color: #b91c1c; font-weight: bold; }
  .neutro { color: #666; }
  .grupo { margin: 8px 0 2px; font-weight: bold; font-size: 10px; text-transform: uppercase; color: #444; }
  .obs { margin: 2px 0 0; color: #444; font-size: 10px; }
  .fotos { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
  .fotos img { width: 150px; height: 112px; object-fit: cover; border: 1px solid #999; }
  .barra { position: sticky; top: 0; background: #fff; padding: 8px 0; margin-bottom: 8px; border-bottom: 1px solid #ddd; text-align: right; }
  .barra button { font: inherit; font-size: 13px; font-weight: bold; padding: 8px 14px; border-radius: 8px; border: 1px solid #333; background: #111; color: #fff; cursor: pointer; }
  @media screen { body { max-width: 820px; margin: 0 auto; padding: 0 12px 24px; } }
  @media print { .barra { display: none; } }
  footer { margin-top: 16px; border-top: 1px solid #000; padding-top: 4px; font-size: 9px; }
</style></head><body>
${imprimirAoAbrir ? "" : `<div class="barra"><button type="button" onclick="window.print()">Baixar PDF</button></div>`}
<header>
  <div class="empresa">Vivaz Cataratas Resort · ManuFlow</div>
  <h1>${escHtml(titulo)}</h1>
  <p style="margin:2px 0">Relatório do checklist aplicado · gerado em ${escHtml(geradoEm)}</p>
</header>
<dl>${identHtml}</dl>
<div class="numeros">
  <div>Itens avaliados<b>${resumo.avaliados}</b></div>
  <div>Aprovados<b class="ok">${resumo.aprovados}</b></div>
  <div>Reprovados<b class="falha">${resumo.reprovados}</b></div>
  <div>Aprovação geral<b>${pct(resumo.percentual)}</b></div>
</div>
${resumo.naoSeAplica ? `<p class="obs">${resumo.naoSeAplica} item(ns) marcado(s) como "não se aplica" ficam fora da conta.</p>` : ""}
<h2>Resultado por área</h2>
<table><thead><tr><th>Área</th><th class="num">Avaliados</th><th class="num">Aprovados</th><th class="num">Reprovados</th><th class="num">Aprovação</th><th>Situação</th></tr></thead>
<tbody>${areasHtml}</tbody></table>
<p class="obs">Área aprovada com ${META_APROVACAO_AREA}% ou mais de aprovação. Percentuais consideram o peso de cada item.</p>
${detalhe}
<footer>Vivaz Cataratas Resort · ManuFlow — ${escHtml(titulo)} — gerado em ${escHtml(geradoEm)}</footer>
${imprimirAoAbrir ? "<script>window.onload=function(){window.focus();window.print()}</script>" : ""}
</body></html>`;
}
