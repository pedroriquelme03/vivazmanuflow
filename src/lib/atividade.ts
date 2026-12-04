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
  /** null: não entrou no período. */
  ultimoAcesso: string | null;
  acoes: number;
  online: boolean;
};

/**
 * Uma linha por pessoa: quantas vezes entrou, tempo total, último acesso.
 * Com `equipe`, quem não entrou no período também aparece (no fim da lista).
 */
export function resumoPorPessoa(
  sessoes: SessaoUso[],
  logs: { usuario_id: string | null; tipo: string }[],
  agora = Date.now(),
  equipe: { id: string; nome: string }[] = [],
): ResumoPessoa[] {
  const mapa = new Map<string, ResumoPessoa>();
  const vazio = (id: string, nome: string): ResumoPessoa => ({
    usuario_id: id,
    nome,
    acessos: 0,
    tempoMs: 0,
    ultimoAcesso: null,
    acoes: 0,
    online: false,
  });
  for (const s of sessoes) {
    const atual = mapa.get(s.usuario_id) ?? vazio(s.usuario_id, s.usuario_nome);
    atual.acessos += 1;
    atual.tempoMs += duracaoSessao(s);
    if (!atual.ultimoAcesso || s.ultimo_sinal > atual.ultimoAcesso) atual.ultimoAcesso = s.ultimo_sinal;
    atual.online ||= sessaoOnline(s, agora);
    mapa.set(s.usuario_id, atual);
  }
  for (const l of logs) {
    if (l.tipo !== "acao" || !l.usuario_id) continue;
    const atual = mapa.get(l.usuario_id);
    if (atual) atual.acoes += 1;
  }
  for (const u of equipe) if (!mapa.has(u.id)) mapa.set(u.id, vazio(u.id, u.nome));
  return [...mapa.values()].sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    if (!a.ultimoAcesso || !b.ultimoAcesso) {
      if (a.ultimoAcesso || b.ultimoAcesso) return a.ultimoAcesso ? -1 : 1;
      return a.nome.localeCompare(b.nome, "pt-BR");
    }
    return b.ultimoAcesso.localeCompare(a.ultimoAcesso);
  });
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export type Periodo = {
  /** Botão escolhido (1, 7, 30, 90) ou null quando é por datas. */
  dias: number | null;
  /** "AAAA-MM-DD" das datas escolhidas (horário de Brasília). */
  de: string | null;
  ate: string | null;
  desdeIso: string;
  ateIso: string | null;
};

/**
 * Período da tela de logs: datas "de/até" (dia inteiro, horário de Brasília)
 * ou um dos botões de últimos dias (padrão 7).
 */
export function periodoDoFiltro(
  q: { dias?: string; de?: string; ate?: string },
  agora: number,
  opcoes: readonly number[] = [1, 7, 30, 90],
): Periodo {
  let de = q.de && DATA.test(q.de) ? q.de : null;
  let ate = q.ate && DATA.test(q.ate) ? q.ate : null;
  if (de || ate) {
    if (de && ate && de > ate) [de, ate] = [ate, de];
    return {
      dias: null,
      de,
      ate,
      desdeIso: de ? new Date(`${de}T00:00:00-03:00`).toISOString() : new Date(0).toISOString(),
      ateIso: ate ? new Date(`${ate}T23:59:59.999-03:00`).toISOString() : null,
    };
  }
  const dias = opcoes.find((d) => String(d) === q.dias) ?? 7;
  return {
    dias,
    de: null,
    ate: null,
    desdeIso: new Date(agora - dias * 24 * 60 * 60 * 1000).toISOString(),
    ateIso: null,
  };
}

export const ROTULO_TIPO: Record<string, string> = {
  acesso: "Entrou",
  login: "Login",
  logout: "Saiu",
  pagina: "Tela",
  acao: "Ação",
};
