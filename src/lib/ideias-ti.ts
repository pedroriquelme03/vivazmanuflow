/** Ideias do TI: tipos, rótulos e regras puras (sem banco). */

export const TIPOS = ["novo", "melhoria", "resolucao", "estudo"] as const;
export const STATUS = ["ideia", "analise", "planejada", "andamento", "concluida", "arquivada"] as const;
export const PRIORIDADES = ["alta", "media", "baixa"] as const;

export type TipoIdeia = (typeof TIPOS)[number];
export type StatusIdeia = (typeof STATUS)[number];
export type PrioridadeIdeia = (typeof PRIORIDADES)[number];

export type ItemInfo = { texto: string; ok: boolean };
export type Topico = { titulo: string; texto: string };

export type Ideia = {
  id: string;
  titulo: string;
  subtitulo: string | null;
  tipo: TipoIdeia;
  status: StatusIdeia;
  prioridade: PrioridadeIdeia;
  quem_pediu: string | null;
  setor: string | null;
  responsavel: string | null;
  problema: string | null;
  proposta: string | null;
  beneficios: string | null;
  informacoes: ItemInfo[];
  topicos: Topico[];
  tags: string[];
  esforco: string | null;
  custo_estimado: string | null;
  data_inicio: string | null;
  data_prevista: string | null;
  fixada: boolean;
  criado_por_nome: string | null;
  criado_em: string;
  atualizado_em: string;
};

export const TIPO_INFO: Record<TipoIdeia, { rotulo: string; emoji: string; faixa: string; chip: string }> = {
  novo: { rotulo: "Algo novo", emoji: "✨", faixa: "from-violet-500 to-fuchsia-500", chip: "bg-violet-50 text-violet-700 ring-violet-200" },
  melhoria: { rotulo: "Melhoria", emoji: "🚀", faixa: "from-sky-500 to-cyan-400", chip: "bg-sky-50 text-sky-700 ring-sky-200" },
  resolucao: { rotulo: "Resolução", emoji: "🛠️", faixa: "from-amber-500 to-orange-400", chip: "bg-amber-50 text-amber-700 ring-amber-200" },
  estudo: { rotulo: "Estudo", emoji: "📚", faixa: "from-emerald-500 to-teal-400", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export const STATUS_INFO: Record<StatusIdeia, { rotulo: string; ponto: string; chip: string }> = {
  ideia: { rotulo: "Ideia", ponto: "bg-violet-400", chip: "bg-violet-50 text-violet-700" },
  analise: { rotulo: "Em análise", ponto: "bg-amber-400", chip: "bg-amber-50 text-amber-700" },
  planejada: { rotulo: "Planejada", ponto: "bg-sky-400", chip: "bg-sky-50 text-sky-700" },
  andamento: { rotulo: "Em andamento", ponto: "bg-blue-500", chip: "bg-blue-50 text-blue-700" },
  concluida: { rotulo: "Concluída", ponto: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700" },
  arquivada: { rotulo: "Arquivada", ponto: "bg-slate-400", chip: "bg-slate-100 text-slate-600" },
};

export const PRIORIDADE_INFO: Record<PrioridadeIdeia, { rotulo: string; chip: string }> = {
  alta: { rotulo: "Alta", chip: "bg-rose-50 text-rose-700 ring-rose-200" },
  media: { rotulo: "Média", chip: "bg-amber-50 text-amber-700 ring-amber-200" },
  baixa: { rotulo: "Baixa", chip: "bg-slate-50 text-slate-600 ring-slate-200" },
};

function umDe<T extends string>(lista: readonly T[], valor: unknown, padrao: T): T {
  return lista.includes(valor as T) ? (valor as T) : padrao;
}

function textoOuNulo(v: unknown) {
  return typeof v === "string" && v.trim() ? v : null;
}

/** Converte a linha do banco (jsonb solto) num objeto seguro para a tela. */
export function normalizarIdeia(linha: Record<string, unknown>): Ideia {
  const infos = Array.isArray(linha.informacoes) ? linha.informacoes : [];
  const topicos = Array.isArray(linha.topicos) ? linha.topicos : [];
  const criador = linha.criador as { nome?: string } | null | undefined;
  return {
    id: String(linha.id),
    titulo: String(linha.titulo ?? ""),
    subtitulo: textoOuNulo(linha.subtitulo),
    tipo: umDe(TIPOS, linha.tipo, "novo"),
    status: umDe(STATUS, linha.status, "ideia"),
    prioridade: umDe(PRIORIDADES, linha.prioridade, "media"),
    quem_pediu: textoOuNulo(linha.quem_pediu),
    setor: textoOuNulo(linha.setor),
    responsavel: textoOuNulo(linha.responsavel),
    problema: textoOuNulo(linha.problema),
    proposta: textoOuNulo(linha.proposta),
    beneficios: textoOuNulo(linha.beneficios),
    informacoes: infos
      .filter((i): i is { texto: unknown; ok?: unknown } => !!i && typeof i === "object")
      .map((i) => ({ texto: String(i.texto ?? ""), ok: i.ok === true }))
      .filter((i) => i.texto.trim()),
    topicos: topicos
      .filter((t): t is { titulo?: unknown; texto?: unknown } => !!t && typeof t === "object")
      .map((t) => ({ titulo: String(t.titulo ?? ""), texto: String(t.texto ?? "") }))
      .filter((t) => t.titulo.trim() || t.texto.trim()),
    tags: Array.isArray(linha.tags) ? linha.tags.map(String).filter(Boolean) : [],
    esforco: textoOuNulo(linha.esforco),
    custo_estimado: textoOuNulo(linha.custo_estimado),
    data_inicio: textoOuNulo(linha.data_inicio),
    data_prevista: textoOuNulo(linha.data_prevista),
    fixada: linha.fixada === true,
    criado_por_nome: textoOuNulo(criador?.nome),
    criado_em: String(linha.criado_em ?? ""),
    atualizado_em: String(linha.atualizado_em ?? ""),
  };
}

/** "erp, Wi-Fi ,  erp" → ["erp", "Wi-Fi"] (sem repetir, ignorando maiúsculas). */
export function separarTags(texto: string): string[] {
  const vistas = new Set<string>();
  const out: string[] = [];
  for (const parte of texto.split(/[,;\n]/)) {
    const tag = parte.trim().replace(/^#/, "");
    const chave = tag.toLowerCase();
    if (!tag || vistas.has(chave)) continue;
    vistas.add(chave);
    out.push(tag.slice(0, 30));
  }
  return out.slice(0, 12);
}

/** Progresso do "o que precisamos saber": null quando não há itens. */
export function progressoInfo(itens: ItemInfo[]) {
  if (itens.length === 0) return null;
  const feitos = itens.filter((i) => i.ok).length;
  return { feitos, total: itens.length, pct: Math.round((100 * feitos) / itens.length) };
}

/** Procura no texto todo da ideia, sem acento e sem diferenciar maiúsculas. */
export function combinaBusca(ideia: Ideia, busca: string) {
  const alvo = semAcento(busca.trim());
  if (!alvo) return true;
  const campos = [
    ideia.titulo,
    ideia.subtitulo,
    ideia.quem_pediu,
    ideia.setor,
    ideia.responsavel,
    ideia.problema,
    ideia.proposta,
    ideia.beneficios,
    ...ideia.tags,
    ...ideia.topicos.flatMap((t) => [t.titulo, t.texto]),
    ...ideia.informacoes.map((i) => i.texto),
  ];
  return campos.some((c) => c && semAcento(c).includes(alvo));
}

function semAcento(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const PESO_PRIORIDADE: Record<PrioridadeIdeia, number> = { alta: 0, media: 1, baixa: 2 };

/** Fixadas primeiro, depois prioridade e por último as mais mexidas recentemente. */
export function ordenarIdeias(lista: Ideia[]) {
  return [...lista].sort(
    (a, b) =>
      Number(b.fixada) - Number(a.fixada) ||
      PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade] ||
      b.atualizado_em.localeCompare(a.atualizado_em),
  );
}

/** Situação do prazo: atrasada só se ainda não concluiu/arquivou. */
export function situacaoPrazo(ideia: Pick<Ideia, "data_prevista" | "status">, hoje: string) {
  if (!ideia.data_prevista) return null;
  if (ideia.status === "concluida" || ideia.status === "arquivada") return "ok" as const;
  if (ideia.data_prevista < hoje) return "atrasada" as const;
  return "no_prazo" as const;
}

/** "2026-12-02" → "02/12/26". */
export function dataCurta(iso: string | null) {
  if (!iso) return "";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return d && m && a ? `${d}/${m}/${a.slice(2)}` : iso;
}
