import { describe, expect, it } from "vitest";
import { montarHtmlChecklist, resumirChecklist, type ItemRelatorio } from "./checklist-relatorio-pdf";

const item = (area: string, resposta: string | null, extra: Partial<ItemRelatorio> = {}): ItemRelatorio => ({
  area,
  grupo: null,
  pergunta: `Pergunta ${area}`,
  resposta,
  peso: 1,
  valor: null,
  comentario: null,
  imagens: [],
  anexos: [],
  chamados: [],
  ...extra,
});

describe("resumirChecklist", () => {
  it("conta avaliados, aprovados e reprovados, sem N/A nem itens de texto", () => {
    const r = resumirChecklist([
      item("Quarto", "sim"),
      item("Quarto", "nao"),
      item("Quarto", "na"),
      item("Quarto", null, { valor: "Ok" }),
    ]);
    expect(r).toMatchObject({ avaliados: 2, aprovados: 1, reprovados: 1, naoSeAplica: 1, percentual: 50 });
  });

  it("dá o resultado de cada área na ordem em que aparecem", () => {
    const r = resumirChecklist([
      ...Array.from({ length: 9 }, () => item("Quarto", "sim")),
      item("Quarto", "nao"),
      item("Banheiro", "sim"),
      item("Banheiro", "nao"),
      item("Observações", null, { valor: "texto" }),
    ]);
    expect(r.areas.map((a) => [a.area, a.percentual, a.aprovada])).toEqual([
      ["Quarto", 90, true],
      ["Banheiro", 50, false],
      ["Observações", null, null],
    ]);
    expect(r.percentual).toBe(83);
  });

  it("usa o peso de cada item", () => {
    const r = resumirChecklist([item("A", "sim", { peso: 3 }), item("A", "nao", { peso: 1 })]);
    expect(r.percentual).toBe(75);
  });
});

describe("montarHtmlChecklist", () => {
  it("escapa textos e inclui as imagens", () => {
    const html = montarHtmlChecklist(
      {
        checklist: "Revisão <diária>",
        local: "UH 101",
        identificacao: null,
        colaborador: "Ana",
        aplicador: "Gabriel",
        dataReferencia: "07/12/2026",
        inicio: "07/12/2026 08:00",
        fim: "07/12/2026 08:20",
        duracao: "20min",
        itens: [item("Quarto", "nao", { imagens: ["https://x/foto.jpg"] })],
      },
      "07/12/2026 09:00",
    );
    expect(html).toContain("Revisão &lt;diária&gt;");
    expect(html).toContain('<img src="https://x/foto.jpg"');
    expect(html).toContain("Reprovado");
    expect(html).toContain("Gabriel");
  });
});
