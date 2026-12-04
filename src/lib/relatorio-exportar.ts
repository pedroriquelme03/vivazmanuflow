/**
 * Exportar relatórios num formato padrão (sem cores, sem gráficos):
 * - PDF: abre uma janela com o relatório em preto e branco e chama a
 *   impressão do navegador (lá a pessoa escolhe "Salvar como PDF").
 * - Excel: planilha CSV separada por ponto e vírgula, que o Excel em
 *   português abre direto.
 *
 * Qualquer tela que gere relatório pode montar um RelatorioDoc e usar
 * imprimirRelatorio / baixarRelatorioCsv.
 */

export type Celula = string | number | null | undefined;

export type SecaoRelatorio = {
  titulo: string;
  colunas: string[];
  linhas: Celula[][];
  /** Linha de total no fim da tabela, opcional. */
  rodape?: Celula[];
  /** Texto quando não há linhas. */
  vazio?: string;
  /** Colunas alinhadas à direita (índices), para números. */
  direita?: number[];
};

export type RelatorioDoc = {
  titulo: string;
  /** Ex.: "Período: 01/11/2026 a 30/11/2026". */
  subtitulo?: string;
  /** Filtros aplicados, um por item ("Colaborador: Fulano"). */
  filtros?: string[];
  /** Pares rótulo/valor mostrados como quadro de resumo. */
  resumo?: [string, Celula][];
  secoes: SecaoRelatorio[];
};

const EMPRESA = "Vivaz Cataratas Resort · ManuFlow";

export function escHtml(v: Celula): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Data e hora de agora em São Paulo, "04/12/2026 14:30". */
export function agoraSp(): string {
  return fmtDataHora(new Date().toISOString());
}

/** "2026-12-04T17:30:00Z" → "04/12/2026 14:30" (horário de São Paulo). */
export function fmtDataHora(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(",", "");
}

/** "2026-12-04" → "04/12/2026". */
export function fmtDataIso(dia: string): string {
  const [y, m, d] = dia.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** Minutos → "45min", "2h", "1h 30min"; vazio quando não há valor. */
export function fmtDuracao(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(min)) return "";
  const total = Math.max(0, Math.round(min));
  if (total < 60) return `${total}min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
}

/** Minutos entre duas datas ISO, ou null se faltar uma delas. */
export function minutosEntre(
  inicio: string | null | undefined,
  fim: string | null | undefined,
): number | null {
  if (!inicio || !fim) return null;
  const diff = (Date.parse(fim) - Date.parse(inicio)) / 60_000;
  return Number.isFinite(diff) && diff >= 0 ? Math.round(diff) : null;
}

function tabelaHtml(s: SecaoRelatorio): string {
  const dir = new Set(s.direita ?? []);
  const cls = (i: number) => (dir.has(i) ? ' class="num"' : "");
  const cab = s.colunas.map((c, i) => `<th${cls(i)}>${escHtml(c)}</th>`).join("");
  const corpo =
    s.linhas.length === 0
      ? `<tr><td colspan="${s.colunas.length}" class="vazio">${escHtml(
          s.vazio ?? "Nenhum registro.",
        )}</td></tr>`
      : s.linhas
          .map(
            (l) => `<tr>${l.map((c, i) => `<td${cls(i)}>${escHtml(c)}</td>`).join("")}</tr>`,
          )
          .join("");
  const rodape = s.rodape
    ? `<tfoot><tr>${s.rodape.map((c, i) => `<td${cls(i)}>${escHtml(c)}</td>`).join("")}</tr></tfoot>`
    : "";
  return `<section><h2>${escHtml(s.titulo)}</h2><table><thead><tr>${cab}</tr></thead><tbody>${corpo}</tbody>${rodape}</table></section>`;
}

/** HTML completo do relatório, pronto para imprimir. */
export function montarHtmlRelatorio(r: RelatorioDoc, geradoEm = agoraSp()): string {
  const filtros =
    r.filtros && r.filtros.length > 0
      ? `<p class="meta"><b>Filtros:</b> ${r.filtros.map(escHtml).join(" · ")}</p>`
      : "";
  const resumo =
    r.resumo && r.resumo.length > 0
      ? `<table class="resumo"><tbody>${r.resumo
          .map(([k, v]) => `<tr><th>${escHtml(k)}</th><td>${escHtml(v)}</td></tr>`)
          .join("")}</tbody></table>`
      : "";
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8" />
<title>${escHtml(r.titulo)}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; margin: 0; }
  header { border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 10px; }
  .empresa { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; }
  h1 { font-size: 16px; margin: 2px 0; }
  .meta { margin: 2px 0; }
  h2 { font-size: 12px; margin: 14px 0 4px; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #000; padding: 3px 5px; text-align: left; vertical-align: top; }
  thead th { background: #e5e5e5; font-weight: bold; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  tfoot td { font-weight: bold; background: #f2f2f2; }
  .num { text-align: right; white-space: nowrap; }
  .vazio { text-align: center; font-style: italic; }
  table.resumo { width: auto; min-width: 50%; margin-top: 8px; }
  table.resumo th { background: #f2f2f2; width: 60%; }
  footer { margin-top: 16px; border-top: 1px solid #000; padding-top: 4px; font-size: 9px; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
</style></head><body>
<header>
  <div class="empresa">${escHtml(EMPRESA)}</div>
  <h1>${escHtml(r.titulo)}</h1>
  ${r.subtitulo ? `<p class="meta">${escHtml(r.subtitulo)}</p>` : ""}
  ${filtros}
  <p class="meta">Gerado em ${escHtml(geradoEm)}</p>
</header>
${resumo}
${r.secoes.map(tabelaHtml).join("\n")}
<footer>${escHtml(EMPRESA)} — ${escHtml(r.titulo)} — gerado em ${escHtml(geradoEm)}</footer>
<script>window.onload=function(){window.focus();window.print()}</script>
</body></html>`;
}

/**
 * Abre o relatório numa janela (nova, ou a que já foi aberta no clique)
 * e chama a impressão (Salvar como PDF).
 */
export function imprimirRelatorio(r: RelatorioDoc, janela?: Window | null): boolean {
  const w = janela ?? window.open("", "_blank");
  if (!w) return false;
  w.document.open();
  w.document.write(montarHtmlRelatorio(r));
  w.document.close();
  return true;
}

function celulaCsv(c: Celula): string {
  return `"${String(c ?? "").replace(/"/g, '""')}"`;
}

/** Texto CSV (ponto e vírgula) a partir de linhas. */
export function csvDe(linhas: Celula[][]): string {
  return linhas.map((l) => l.map(celulaCsv).join(";")).join("\r\n");
}

/** O relatório inteiro numa planilha: cabeçalho, resumo e cada tabela em sequência. */
export function relatorioParaLinhas(r: RelatorioDoc, geradoEm = agoraSp()): Celula[][] {
  const linhas: Celula[][] = [[EMPRESA], [r.titulo]];
  if (r.subtitulo) linhas.push([r.subtitulo]);
  if (r.filtros && r.filtros.length > 0) linhas.push([`Filtros: ${r.filtros.join(" · ")}`]);
  linhas.push([`Gerado em ${geradoEm}`]);
  if (r.resumo && r.resumo.length > 0) {
    linhas.push([], ["Resumo"]);
    for (const par of r.resumo) linhas.push([par[0], par[1]]);
  }
  for (const s of r.secoes) {
    linhas.push([], [s.titulo], s.colunas);
    if (s.linhas.length === 0) linhas.push([s.vazio ?? "Nenhum registro."]);
    linhas.push(...s.linhas);
    if (s.rodape) linhas.push(s.rodape);
  }
  return linhas;
}

export function baixarCsv(nome: string, linhas: Celula[][]) {
  const blob = new Blob(["﻿" + csvDe(linhas)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function baixarRelatorioCsv(nome: string, r: RelatorioDoc) {
  baixarCsv(nome, relatorioParaLinhas(r));
}

/** Nome de arquivo sem acentos/espaços: "Atividades João" → "atividades-joao". */
export function nomeArquivo(...partes: string[]): string {
  return partes
    .join("-")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
