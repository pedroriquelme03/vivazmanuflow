import { describe, expect, it } from "vitest";
import { fechamentoDoMes, mediaGeral } from "./checklist-fechamento";

const v = (colaboradorId: string, colaborador: string, nota: number | null, nao = 0, setor = "Governança") => ({
  colaboradorId,
  colaborador,
  setor,
  nota,
  nao,
});

describe("fechamento do mês", () => {
  it("faz a média das notas de cada colaborador e ignora checklist sem nota", () => {
    const linhas = fechamentoDoMes([
      v("m", "Maria", 100),
      v("m", "Maria", 80, 2),
      v("a", "Ana", 50, 5),
      v("a", "Ana", null),
      v("r", "Rafa", 90, 1, "Recreação"),
    ]);
    expect(linhas).toEqual([
      { id: "a", nome: "Ana", setor: "Governança", vistorias: 1, nao: 5, media: 50, menor: 50, maior: 50, produtividade: 200 },
      { id: "m", nome: "Maria", setor: "Governança", vistorias: 2, nao: 2, media: 90, menor: 80, maior: 100, produtividade: 280 },
      { id: "r", nome: "Rafa", setor: "Recreação", vistorias: 1, nao: 1, media: 90, menor: 90, maior: 90, produtividade: 280 },
    ]);
  });

  it("mesmo nome com cadastros diferentes não se misturam", () => {
    expect(fechamentoDoMes([v("1", "Ana", 100), v("2", "Ana", 0)])).toHaveLength(2);
  });

  it("média geral pesa pela quantidade de checklists", () => {
    const linhas = fechamentoDoMes([v("m", "Maria", 100), v("m", "Maria", 80), v("a", "Ana", 60)]);
    expect(mediaGeral(linhas)).toBe(80);
    expect(mediaGeral([])).toBeNull();
  });
});
