/**
 * E-mail das 8h sobre a Ronda Operacional da noite anterior: feita (com o resumo),
 * começada e não finalizada, ou não feita. Aqui ficam só a regra e o texto; a busca
 * no banco e o envio estão em ronda-diaria-servidor.ts.
 */
import { formatarDataCurta, hojeEmSaoPaulo } from "@/lib/checklist-inspecao";
import type { RelatorioChecklist, ResumoChecklist } from "@/lib/checklist-relatorio-pdf";
import { escHtml } from "@/lib/relatorio-exportar";

const HORA = 3_600_000;

/**
 * A noite que o e-mail de hoje confere. A ronda pode começar depois da meia-noite, então
 * "a noite de ontem" vai do meio-dia de ontem às 8h de hoje (Brasília, UTC-3 o ano todo).
 * O corte é sempre às 8h em ponto, mesmo que o agendamento rode alguns minutos depois.
 */
export function noiteAnterior(agora = new Date()) {
  const corte = new Date(`${hojeEmSaoPaulo(agora)}T08:00:00-03:00`);
  return {
    /** Dia em que a noite começou (aaaa-mm-dd). */
    dia: hojeEmSaoPaulo(new Date(corte.getTime() - 24 * HORA)),
    inicio: new Date(corte.getTime() - 20 * HORA),
    corte,
    corteAnterior: new Date(corte.getTime() - 24 * HORA),
  };
}

export type Noite = ReturnType<typeof noiteAnterior>;

export type RondaLinha = {
  id: string;
  status: string;
  criado_em: string;
  finalizada_em: string | null;
  quem: string;
};

/** Dia da noite em que a ronda começou: antes do meio-dia ainda é a noite do dia anterior. */
export function noiteDaRonda(criadoEm: string) {
  return hojeEmSaoPaulo(new Date(new Date(criadoEm).getTime() - 12 * HORA));
}

/** Separa a ronda da noite (feita, só começada ou nenhuma) das antigas finalizadas com atraso. */
export function classificarRondas(rondas: readonly RondaLinha[], noite: Noite) {
  const ms = (iso: string) => new Date(iso).getTime();
  const validas = rondas.filter((r) => r.status !== "cancelada" && ms(r.criado_em) < noite.corte.getTime());
  const feitaAteOCorte = (r: RondaLinha) =>
    r.status === "finalizada" && r.finalizada_em !== null && ms(r.finalizada_em) < noite.corte.getTime();

  const daNoite = validas
    .filter((r) => ms(r.criado_em) >= noite.inicio.getTime())
    .sort((a, b) => ms(b.criado_em) - ms(a.criado_em));
  const feita = daNoite.find(feitaAteOCorte) ?? null;
  return {
    feita,
    comecada: feita ? null : (daNoite[0] ?? null),
    atrasadas: validas.filter(
      (r) =>
        ms(r.criado_em) < noite.inicio.getTime() &&
        feitaAteOCorte(r) &&
        ms(r.finalizada_em!) >= noite.corteAnterior.getTime(),
    ),
  };
}

export type SituacaoRonda =
  | { tipo: "feita"; quem: string; inicio: string; fim: string; relatorio: RelatorioChecklist; resumo: ResumoChecklist; link: string }
  | { tipo: "comecada"; quem: string; inicio: string }
  | { tipo: "nao_feita"; ultima: { dia: string; quem: string } | null };

export type RondaAtrasada = { dia: string; quem: string; link: string };

/** "SILVANO BUENO" → "Silvano Bueno". */
export function nomeProprio(nome: string) {
  return nome.trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, e: string, l: string) => e + l.toUpperCase());
}

function hora(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

const CORES = { feita: "#047857", comecada: "#b45309", nao_feita: "#b91c1c" } as const;

export function emailRonda(dia: string, s: SituacaoRonda, atrasadas: readonly RondaAtrasada[] = []) {
  const data = formatarDataCurta(dia);
  const titulo = {
    feita: "A ronda de ontem foi feita",
    comecada: "A ronda de ontem não foi finalizada",
    nao_feita: "A ronda de ontem não foi feita",
  }[s.tipo];
  const assunto = `${s.tipo === "feita" ? "✅" : s.tipo === "comecada" ? "⚠️" : "❌"} ${titulo} (${data})`;

  const frases: string[] = [];
  let problemas: { onde: string; detalhes: string[] }[] = [];
  if (s.tipo === "feita") {
    const { avaliados, aprovados, reprovados } = s.resumo;
    frases.push(`${nomeProprio(s.quem)} fez a Ronda Operacional na noite de ${data}, das ${hora(s.inicio)} às ${hora(s.fim)}.`);
    frases.push(
      reprovados
        ? `Itens conferidos: ${avaliados}. Certos: ${aprovados}. Com problema: ${reprovados}.`
        : `Os ${avaliados} itens conferidos estavam certos. Nenhum problema.`,
    );
    problemas = s.relatorio.itens
      .filter((i) => i.resposta === "nao")
      .map((i) => ({
        onde: `${i.area}: ${i.pergunta}`,
        detalhes: [
          "Resposta: Não",
          ...(i.comentario ? [`Observação: ${i.comentario}`] : []),
          ...i.chamados.map((c) => `Chamado aberto: ${c}`),
        ],
      }));
  } else if (s.tipo === "comecada") {
    frases.push(`${nomeProprio(s.quem)} começou a Ronda Operacional da noite de ${data} às ${hora(s.inicio)}, mas não finalizou até as 8h de hoje.`);
    frases.push("Se for finalizada mais tarde, o relatório vem no e-mail de amanhã.");
  } else {
    frases.push(`Ninguém fez a Ronda Operacional na noite de ${data}. A conferência foi feita às 8h de hoje.`);
    if (s.ultima) frases.push(`A última ronda feita foi na noite de ${formatarDataCurta(s.ultima.dia)}, por ${nomeProprio(s.ultima.quem)}.`);
  }
  const linhasAtraso = atrasadas.map((a) => ({
    texto: `A ronda da noite de ${formatarDataCurta(a.dia)}, de ${nomeProprio(a.quem)}, foi finalizada com atraso.`,
    link: a.link,
  }));

  const texto = [
    "Bom dia!",
    "",
    titulo,
    "",
    ...frases,
    ...(problemas.length ? ["", "O que precisa de atenção:", ...problemas.flatMap((p) => [`- ${p.onde}`, ...p.detalhes.map((d) => `  ${d}`)])] : []),
    ...(s.tipo === "feita" ? ["", `Relatório completo com as fotos: ${s.link}`] : []),
    ...(linhasAtraso.length ? ["", ...linhasAtraso.map((l) => `${l.texto} Relatório: ${l.link}`)] : []),
  ].join("\n");

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#222;max-width:600px">
<p style="font-size:12px;color:#666;margin:0 0 12px">Vivaz Cataratas Resort · Ronda Operacional</p>
<p style="margin:0 0 12px">Bom dia!</p>
<h2 style="margin:0 0 12px;font-size:22px;color:${CORES[s.tipo]}">${escHtml(titulo)}</h2>
${frases.map((f) => `<p style="margin:0 0 12px">${escHtml(f)}</p>`).join("\n")}
${
  problemas.length
    ? `<p style="margin:20px 0 8px"><b>O que precisa de atenção</b></p>
<ul style="margin:0;padding-left:20px">${problemas
        .map((p) => `<li style="margin-bottom:10px">${escHtml(p.onde)}${p.detalhes.map((d) => `<br><span style="font-size:14px;color:#555">${escHtml(d)}</span>`).join("")}</li>`)
        .join("")}</ul>`
    : ""
}
${s.tipo === "feita" ? `<p style="margin:24px 0"><a href="${escHtml(s.link)}" style="display:inline-block;background:#111;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Ver relatório completo</a></p>` : ""}
${linhasAtraso.map((l) => `<p style="margin:16px 0 0">${escHtml(l.texto)} <a href="${escHtml(l.link)}">Ver relatório</a></p>`).join("\n")}
</div>`;

  return { assunto, texto, html };
}
