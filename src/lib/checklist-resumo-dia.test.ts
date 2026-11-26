import { describe, expect, it } from "vitest";
import { notaDaInspecao, resumoDoDia, type InspecaoDoDia } from "./checklist-resumo-dia";

const r = (resposta: string | null, pergunta: string, peso = 1, chamados = 0) => ({ resposta, pergunta, peso, chamados });

const base = { checklist: "Revisão diária", colaborador: "Ana", aplicador: "Fabiana" };
const lista: InspecaoDoDia[] = [
  { ...base, id: "a", status: "finalizada", local: "UH 1002", respostas: [r("sim", "Cama"), r("nao", "Frigobar", 1, 1), r("nao", "Cortina")] },
  { ...base, id: "b", status: "finalizada", local: "UH 1105", respostas: [r("sim", "Cama"), r("sim", "Frigobar")] },
  { ...base, id: "c", status: "em_andamento", local: "UH 1002", respostas: [r("nao", "Chuveiro")] },
  { ...base, id: "d", status: "cancelada", local: "UH 1200", respostas: [r("nao", "Cama")] },
  { ...base, id: "e", status: "finalizada", local: null, checklist: "Recreação", respostas: [r(null, "Atividade")] },
];

describe("resumo do dia", () => {
  it("conta checklists, nota média, objeções e chamados (cancelado fica de fora)", () => {
    const s = resumoDoDia(lista);
    expect(s.finalizadas).toBe(3);
    expect(s.emAberto).toBe(1);
    // Notas: a = 33 (1 de 3), b = 100; a Recreação não tem nota.
    expect(s.media).toBe(66.5);
    expect(s.objecoes).toBe(3);
    expect(s.chamados).toBe(1);
  });

  it("agrupa as objeções por local, com quais itens e se abriu chamado", () => {
    const [primeiro, ...resto] = resumoDoDia(lista).objecoesPorLocal;
    expect(primeiro.local).toBe("UH 1002");
    expect(primeiro.total).toBe(3);
    expect(primeiro.itens.map((i) => i.pergunta)).toEqual(["Frigobar", "Cortina", "Chuveiro"]);
    expect(primeiro.itens[0].comChamado).toBe(true);
    expect(resto).toEqual([]);
  });

  it("nota usa o peso das perguntas", () => {
    expect(notaDaInspecao({ respostas: [r("sim", "A", 3), r("nao", "B", 1)] })).toBe(75);
    expect(notaDaInspecao({ respostas: [r(null, "A")] })).toBeNull();
  });
});
