import { describe, expect, it } from "vitest";
import { resumirChecklist, type RelatorioChecklist } from "./checklist-relatorio-pdf";
import { classificarRondas, emailRonda, noiteAnterior, noiteDaRonda, type RondaLinha } from "./ronda-diaria";

// 30/12/2026 às 8h05 em Brasília: confere a noite de 29/12.
const noite = noiteAnterior(new Date("2026-12-30T11:05:00Z"));
const ronda = (id: string, criado_em: string, finalizada_em: string | null, status = finalizada_em ? "finalizada" : "em_andamento"): RondaLinha => ({
  id, criado_em, finalizada_em, status, quem: "SILVANO BUENO",
});

describe("noite conferida", () => {
  it("vai do meio-dia de ontem às 8h de hoje", () => {
    expect(noite.dia).toBe("2026-12-29");
    expect(noite.inicio.toISOString()).toBe("2026-12-29T15:00:00.000Z");
    expect(noite.corte.toISOString()).toBe("2026-12-30T11:00:00.000Z");
  });
  it("ronda começada depois da meia-noite é da noite anterior", () => {
    expect(noiteDaRonda("2026-12-26T03:22:00Z")).toBe("2026-12-25");
    expect(noiteDaRonda("2026-12-22T02:02:00Z")).toBe("2026-12-21");
  });
});

describe("classificarRondas", () => {
  it("feita, mesmo começando depois da meia-noite", () => {
    const r = classificarRondas([ronda("a", "2026-12-30T03:22:00Z", "2026-12-30T05:09:00Z")], noite);
    expect(r.feita?.id).toBe("a");
    expect(r.comecada).toBeNull();
  });
  it("começada e não finalizada até as 8h", () => {
    expect(classificarRondas([ronda("a", "2026-12-30T02:00:00Z", null)], noite).comecada?.id).toBe("a");
    expect(classificarRondas([ronda("a", "2026-12-30T02:00:00Z", "2026-12-30T11:02:00Z")], noite).comecada?.id).toBe("a");
  });
  it("não feita: sem ronda, só a de outra noite ou cancelada", () => {
    const nada = { feita: null, comecada: null, atrasadas: [] };
    expect(classificarRondas([], noite)).toEqual(nada);
    expect(classificarRondas([ronda("a", "2026-12-26T03:22:00Z", "2026-12-26T05:09:00Z")], noite)).toEqual(nada);
    expect(classificarRondas([ronda("a", "2026-12-30T02:00:00Z", null, "cancelada")], noite)).toEqual(nada);
  });
  it("a finalizada depois das 8h entra como atrasada no dia seguinte, uma vez só", () => {
    const lista = [ronda("a", "2026-12-29T02:00:00Z", "2026-12-29T15:00:00Z")];
    expect(classificarRondas(lista, noite).atrasadas.map((r) => r.id)).toEqual(["a"]);
    expect(classificarRondas(lista, noiteAnterior(new Date("2026-12-31T11:05:00Z"))).atrasadas).toEqual([]);
  });
});

describe("emailRonda", () => {
  const item = (pergunta: string, resposta: string, extra = {}) => ({
    area: "GERADOR", grupo: null, pergunta, resposta, peso: 1, valor: null, comentario: null, imagens: [], anexos: [], chamados: [], ...extra,
  });
  const relatorio: RelatorioChecklist = {
    checklist: "RONDA OPERACIONAL", local: null, identificacao: null, colaborador: null, aplicador: "SILVANO BUENO",
    dataReferencia: "29/12/2026", inicio: "", fim: "", duracao: null,
    itens: [
      item("O painel está ligado?", "sim"),
      item("O nível de óleo está correto?", "nao", { comentario: "Abaixo do <mínimo>", chamados: ["Manutenção: completar o óleo"] }),
    ],
  };
  const feita = emailRonda("2026-12-29", {
    tipo: "feita", quem: "SILVANO BUENO", inicio: "2026-12-30T02:02:00Z", fim: "2026-12-30T04:39:00Z",
    relatorio, resumo: resumirChecklist(relatorio.itens), link: "https://exemplo/relatorio/x",
  });
  const naoFeita = emailRonda("2026-12-29", { tipo: "nao_feita", ultima: { dia: "2026-12-25", quem: "SILVANO BUENO" } });

  it("feita: quem, horário, problemas e link", () => {
    expect(feita.assunto).toBe("✅ A ronda de ontem foi feita (29/12/2026)");
    expect(feita.texto).toContain("Silvano Bueno fez a Ronda Operacional na noite de 29/12/2026, das 23:02 às 01:39.");
    expect(feita.texto).toContain("Itens conferidos: 2. Certos: 1. Com problema: 1.");
    expect(feita.texto).toContain("O nível de óleo está correto?");
    expect(feita.texto).not.toContain("O painel está ligado?");
    expect(feita.html).toContain("Abaixo do &lt;mínimo&gt;");
    expect(feita.html).toContain("https://exemplo/relatorio/x");
  });
  it("não feita: diz quando foi a última", () => {
    expect(naoFeita.assunto).toBe("❌ A ronda de ontem não foi feita (29/12/2026)");
    expect(naoFeita.texto).toContain("A última ronda feita foi na noite de 25/12/2026, por Silvano Bueno.");
  });
  it("começada e atrasada", () => {
    const e = emailRonda("2026-12-29", { tipo: "comecada", quem: "SILVANO BUENO", inicio: "2026-12-30T02:00:00Z" }, [
      { dia: "2026-12-28", quem: "SILVANO BUENO", link: "https://exemplo/relatorio/y" },
    ]);
    expect(e.texto).toContain("mas não finalizou até as 8h de hoje");
    expect(e.texto).toContain("noite de 28/12/2026, de Silvano Bueno, foi finalizada com atraso. Relatório: https://exemplo/relatorio/y");
  });
});
