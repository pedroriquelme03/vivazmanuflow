/**
 * Logs de uso (Admin → Logs): nomes das telas, tempo no sistema e resumo
 * por pessoa. Tudo puro, para testar sem banco.
 */

/** Cookie com o id do acesso atual: o logout (no servidor) usa para fechá-lo. */
export const COOKIE_SESSAO = "vivaz_sessao";

/** De quanto em quanto tempo o navegador avisa "ainda estou aqui". */
export const INTERVALO_SINAL_MS = 60_000;

/** Telas conhecidas, da mais específica para a mais geral. */
const TELAS: [string, string][] = [
  ["/admin/logs", "Logs de uso"],
  ["/admin/projetos", "Projetos"],
  ["/admin/eventos", "Eventos"],
  ["/admin/areas", "Áreas"],
  ["/admin", "Cadastros"],
  ["/lider/metricas", "Métricas"],
  ["/lider/preventivas", "Preventivas"],
  ["/lider/sistemas", "Sistemas"],
  ["/lider/ideias", "Ideias"],
  ["/lider", "Quadro de chamados"],
  ["/colaborador", "Painel do colaborador"],
  ["/solicitante/abrir", "Abrir chamado"],
  ["/solicitante", "Painel do solicitante"],
  ["/chamados/abrir", "Abrir chamado"],
  ["/chamados", "Meus chamados"],
  ["/governanca/nova", "Novo checklist"],
  ["/governanca/inspecao", "Checklist"],
  ["/governanca/relatorio-diario", "Relatório diário"],
  ["/governanca/recreacao", "Recreação"],
  ["/governanca/como-funciona", "Como funciona"],
  ["/governanca/admin/kanban", "Quadro do checklist"],
  ["/governanca/admin/inspecoes", "Checklists feitos"],
  ["/governanca/admin/processos", "Modelos de checklist"],
  ["/governanca/admin/relatorios", "Relatórios do checklist"],
  ["/governanca/admin/fechamento", "Fechamento do mês"],
  ["/governanca/admin", "Cadastros do checklist"],
  ["/governanca", "Início do checklist"],
  ["/novidades", "Novidades"],
  ["/equipamento", "Equipamento (QR)"],
  ["/quadro", "Quadro da TV"],
  ["/acompanhar", "Acompanhar chamado"],
  ["/abrir", "Abrir chamado"],
];

/** "/lider/metricas?x=1" → "Métricas". Telas fora da lista ficam com o caminho. */
export function nomeDaTela(caminho: string): string {
  const path = (caminho.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/";
  for (const [prefixo, nome] of TELAS) {
    if (path === prefixo || path.startsWith(`${prefixo}/`)) return nome;
  }
  return path;
}

/** Telas que não contam como "uso" (entrada, login, telas públicas). */
export function telaRegistravel(caminho: string): boolean {
  const path = caminho.split(/[?#]/)[0] || "/";
  return !(
    path === "/" ||
    path.startsWith("/login") ||
    path.startsWith("/solicitar-login") ||
    path.startsWith("/acompanhar") ||
    path.startsWith("/quadro")
  );
}

/** Celular, tablet ou computador + navegador, a partir do user agent. */
export function dispositivoCurto(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  const tipo = /ipad|tablet/.test(ua)
    ? "Tablet"
    : /mobi|iphone|android/.test(ua)
      ? "Celular"
      : "Computador";
  const navegador = ua.includes("edg/")
    ? "Edge"
    : ua.includes("opr/")
      ? "Opera"
      : ua.includes("samsungbrowser")
        ? "Samsung"
        : ua.includes("chrome") || ua.includes("crios")
          ? "Chrome"
          : ua.includes("firefox") || ua.includes("fxios")
            ? "Firefox"
            : ua.includes("safari")
              ? "Safari"
              : null;
  return navegador ? `${tipo} · ${navegador}` : tipo;
}

/** 45_000 → "menos de 1 min"; 3_900_000 → "1 h 5 min". */
export function formatarDuracao(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return "menos de 1 min";
  const h = Math.floor(min / 60);
  const resto = min % 60;
  if (h === 0) return `${min} min`;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

export type SessaoUso = {
  id: string;
  usuario_id: string;
  usuario_nome: string;
  inicio: string;
  ultimo_sinal: string;
  fim: string | null;
  dispositivo: string | null;
  pagina_atual: string | null;
};

/**
 * Tempo de um acesso. Soma 1 minuto de sinal: quem abriu e saiu logo
 * esteve lá pelo menos até o próximo sinal (que não chegou).
 */
export function duracaoSessao(s: Pick<SessaoUso, "inicio" | "ultimo_sinal" | "fim">): number {
  const inicio = Date.parse(s.inicio);
  const fimSinal = Date.parse(s.ultimo_sinal);
  const fim = s.fim ? Date.parse(s.fim) : fimSinal + INTERVALO_SINAL_MS;
  return Math.max(0, Math.max(fim, fimSinal) - inicio);
}

/** Online agora: mandou sinal nos últimos 2 minutos e não saiu. */
export function sessaoOnline(s: Pick<SessaoUso, "ultimo_sinal" | "fim">, agora = Date.now()): boolean {
  return !s.fim && agora - Date.parse(s.ultimo_sinal) < 2 * INTERVALO_SINAL_MS;
}

export type ResumoPessoa = {
  usuario_id: string;
  nome: string;
  acessos: number;
  tempoMs: number;
  ultimoAcesso: string;
  acoes: number;
  online: boolean;
};

/** Uma linha por pessoa: quantas vezes entrou, tempo total, último acesso. */
export function resumoPorPessoa(
  sessoes: SessaoUso[],
  logs: { usuario_id: string | null; tipo: string }[],
  agora = Date.now(),
): ResumoPessoa[] {
  const mapa = new Map<string, ResumoPessoa>();
  for (const s of sessoes) {
    const atual = mapa.get(s.usuario_id) ?? {
      usuario_id: s.usuario_id,
      nome: s.usuario_nome,
      acessos: 0,
      tempoMs: 0,
      ultimoAcesso: s.ultimo_sinal,
      acoes: 0,
      online: false,
    };
    atual.acessos += 1;
    atual.tempoMs += duracaoSessao(s);
    if (s.ultimo_sinal > atual.ultimoAcesso) atual.ultimoAcesso = s.ultimo_sinal;
    atual.online ||= sessaoOnline(s, agora);
    mapa.set(s.usuario_id, atual);
  }
  for (const l of logs) {
    if (l.tipo !== "acao" || !l.usuario_id) continue;
    const atual = mapa.get(l.usuario_id);
    if (atual) atual.acoes += 1;
  }
  return [...mapa.values()].sort((a, b) =>
    a.online === b.online ? b.ultimoAcesso.localeCompare(a.ultimoAcesso) : a.online ? -1 : 1,
  );
}

export const ROTULO_TIPO: Record<string, string> = {
  acesso: "Entrou",
  login: "Login",
  logout: "Saiu",
  pagina: "Tela",
  acao: "Ação",
};
