import { describe, expect, it } from "vitest";
import { compararComOntem, inicioEFim, numerosDoDia, porSetor, serieDiaria, somarDias, type InspecaoPainel } from "./checklist-painel";

const r = (resposta: string | null, chamados = 0) => ({ resposta, peso: 1, chamados });
const HOJE = "2026-12-02";
const ONTEM = "2026-12-01";

const lista: InspecaoPainel[] = [
  { status: "finalizada", dataReferencia: HOJE, setor: "Governança", respostas: [r("sim"), r("nao", 1)] },
  { status: "finalizada", dataReferencia: HOJE, setor: "Governança", respostas: [r("sim"), r("sim")] },
  { status: "em_andamento", dataReferencia: HOJE, setor: "Manutenção", respostas: [r("nao")] },
  { status: "cancelada", dataReferencia: HOJE, setor: "Manutenção", respostas: [r("nao")] },
  { status: "finalizada", dataReferencia: ONTEM, setor: "Governança", respostas: [r("sim")] },
  { status: "finalizada", dataReferencia: "2026-11-20", setor: "Governança", respostas: [r("sim")] },
];

describe("painel do dia", () => {
  it("conta os números do dia sem os cancelados", () => {
    expect(numerosDoDia(lista, HOJE)).toEqual({ finalizadas: 2, emAberto: 1, media: 75, objecoes: 2, chamados: 1 });
    expect(numerosDoDia(lista, ONTEM)).toEqual({ finalizadas: 1, emAberto: 0, media: 100, objecoes: 0, chamados: 0 });
  });

  it("monta os últimos 7 dias terminando hoje, com zero nos dias vazios", () => {
    const serie = serieDiaria(lista, HOJE);
    expect(serie).toHaveLength(7);
    expect(serie[0].data).toBe("2026-11-26");
    expect(serie.at(-1)).toEqual({ data: HOJE, finalizadas: 2 });
    expect(serie.at(-2)).toEqual({ data: ONTEM, finalizadas: 1 });
    expect(serie[0].finalizadas).toBe(0);
  });

  it("separa hoje por setor", () => {
    const setores = porSetor(lista, HOJE);
    expect(setores.map((s) => s.setor)).toEqual(["Governança", "Manutenção"]);
    expect(setores[1]).toMatchObject({ finalizadas: 0, emAberto: 1, objecoes: 1 });
  });

  it("compara com ontem em palavras", () => {
    expect(compararComOntem(5, 2, true)).toEqual({ texto: "▲ 3 a mais", tom: "bom" });
    expect(compararComOntem(1, 4, false)).toEqual({ texto: "▼ 3 a menos", tom: "bom" });
    expect(compararComOntem(90, 92.5, true, "nota")).toEqual({ texto: "▼ caiu 2,5 pontos", tom: "ruim" });
    expect(compararComOntem(3, 3)).toEqual({ texto: "igual a ontem", tom: "neutro" });
    expect(compararComOntem(80, null, true).tom).toBe("neutro");
  });

  it("início e fim no horário de Brasília, com o dia do fim só quando muda", () => {
    expect(inicioEFim("2026-12-28T17:00:00Z", "2026-12-28T17:32:00Z")).toBe("28/12 14:00 às 14:32");
    expect(inicioEFim("2026-12-29T02:50:00Z", "2026-12-29T03:10:00Z")).toBe("28/12 23:50 às 29/12 00:10");
  });

  it("soma dias atravessando o mês", () => {
    expect(somarDias("2026-12-01", -1)).toBe("2026-11-30");
  });
});
