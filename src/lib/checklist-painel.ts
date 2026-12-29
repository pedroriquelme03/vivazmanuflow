/**
 * Painel do dia do Checklist (tela Início): números de hoje comparados com
 * ontem, os últimos 7 dias e o resumo por setor. Quem vê o quê já vem filtrado
 * pelo banco (admin: tudo; líder: os setores dele; aplicador: os próprios).
 */
import { emAberto } from "./checklist-inspecao";
import { notaPonderada } from "./checklist-regras";

export type InspecaoPainel = {
  status: string;
  /** aaaa-mm-dd */
  dataReferencia: string;
  setor: string | null;
  respostas: { resposta: string | null; peso: number; chamados: number }[];
};

export type NumerosDoDia = {
  finalizadas: number;
  emAberto: number;
  /** Nota média dos finalizados (null quando nenhum tem item Sim/Não). */
  media: number | null;
  /** Itens respondidos com "Não". */
  objecoes: number;
  /** Chamados para a manutenção abertos pelos checklists do dia. */
  chamados: number;
};

/** Nota do checklist com o peso de cada pergunta (null quando não tem item Sim/Não). */
export function notaDe(i: Pick<InspecaoPainel, "respostas">) {
  return notaPonderada(i.respostas);
}

/** "aaaa-mm-dd" deslocado em dias (sem passar por fuso). */
export function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function numerosDoDia(lista: readonly InspecaoPainel[], dia: string): NumerosDoDia {
  const doDia = lista.filter((i) => i.dataReferencia === dia && i.status !== "cancelada");
  const finalizadas = doDia.filter((i) => i.status === "finalizada");
  const notas = finalizadas.map(notaDe).filter((n): n is number => n !== null);
  let objecoes = 0;
  let chamados = 0;
  for (const i of doDia) {
    for (const r of i.respostas) {
      if (r.resposta === "nao") objecoes += 1;
      chamados += r.chamados;
    }
  }
  return {
    finalizadas: finalizadas.length,
    emAberto: doDia.filter((i) => emAberto(i.status)).length,
    media: notas.length ? Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10 : null,
    objecoes,
    chamados,
  };
}

/** Finalizados por dia nos últimos `dias` dias (o último é hoje). */
export function serieDiaria(lista: readonly Pick<InspecaoPainel, "status" | "dataReferencia">[], hoje: string, dias = 7) {
  const contagem = new Map<string, number>();
  for (const i of lista) {
    if (i.status === "finalizada") contagem.set(i.dataReferencia, (contagem.get(i.dataReferencia) ?? 0) + 1);
  }
  return Array.from({ length: dias }, (_, n) => {
    const data = somarDias(hoje, n - (dias - 1));
    return { data, finalizadas: contagem.get(data) ?? 0 };
  });
}

export type LinhaSetor = NumerosDoDia & { setor: string };

/** Números de hoje separados por setor (setores com mais checklists primeiro). */
export function porSetor(lista: readonly InspecaoPainel[], dia: string): LinhaSetor[] {
  const grupos = new Map<string, InspecaoPainel[]>();
  for (const i of lista) {
    if (i.dataReferencia !== dia || i.status === "cancelada") continue;
    const setor = i.setor ?? "Sem setor";
    grupos.set(setor, [...(grupos.get(setor) ?? []), i]);
  }
  return [...grupos.entries()]
    .map(([setor, itens]) => ({ setor, ...numerosDoDia(itens, dia) }))
    .sort((a, b) => b.finalizadas + b.emAberto - (a.finalizadas + a.emAberto) || a.setor.localeCompare(b.setor, "pt-BR"));
}

/** "28/12 14:00 às 14:32"; repete o dia no fim quando terminou em outro (horário de Brasília). */
export function inicioEFim(inicio: string, fim: string) {
  const parte = (iso: string, opcoes: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...opcoes }).format(new Date(iso));
  const dia = (iso: string) => parte(iso, { day: "2-digit", month: "2-digit" });
  const hora = (iso: string) => parte(iso, { hour: "2-digit", minute: "2-digit" });
  const diaFim = dia(fim) === dia(inicio) ? "" : `${dia(fim)} `;
  return `${dia(inicio)} ${hora(inicio)} às ${diaFim}${hora(fim)}`;
}

export type Comparacao = {
  /** "▲ 3 a mais", "▼ caiu 4,5", "igual a ontem"… */
  texto: string;
  /** bom = verde, ruim = vermelho, neutro = cinza. */
  tom: "bom" | "ruim" | "neutro";
};

/**
 * Hoje comparado com ontem, em palavras. melhorSeMaior: true = subir é bom,
 * false = descer é bom (ex.: objeções), undefined = só informa.
 */
export function compararComOntem(
  hoje: number | null,
  ontem: number | null,
  melhorSeMaior?: boolean,
  formato: "quantidade" | "nota" = "quantidade",
): Comparacao {
  if (hoje === null || ontem === null) return { texto: "sem dado de ontem para comparar", tom: "neutro" };
  const dif = Math.round((hoje - ontem) * 10) / 10;
  if (dif === 0) return { texto: "igual a ontem", tom: "neutro" };
  const subiu = dif > 0;
  const tom = melhorSeMaior === undefined ? "neutro" : subiu === melhorSeMaior ? "bom" : "ruim";
  const valor = Math.abs(dif).toLocaleString("pt-BR");
  const texto =
    formato === "nota" ? `${subiu ? "▲ subiu" : "▼ caiu"} ${valor} ponto${Math.abs(dif) === 1 ? "" : "s"}` : `${subiu ? "▲" : "▼"} ${valor} a ${subiu ? "mais" : "menos"}`;
  return { texto, tom };
}
