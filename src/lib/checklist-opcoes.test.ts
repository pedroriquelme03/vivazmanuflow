import { describe, expect, it } from "vitest";
import { ehOpcaoNova, filtrarOpcoes, limparOpcao, normalizarOpcao, opcaoExistente } from "./checklist-opcoes";

const atividades = ["Arco e flecha", "Pif paf", "Piquenique", "Caça ao tesouro", "Trilha sensorial", "Hidroginástica"];

describe("lista que aceita opção nova", () => {
  it("compara sem acento, maiúscula e espaço sobrando", () => {
    expect(normalizarOpcao("  Caça   ao TESOURO ")).toBe("caca ao tesouro");
    expect(limparOpcao("  nova   atividade  ")).toBe("Nova atividade");
    expect(limparOpcao("água viva")).toBe("Água viva");
    expect(limparOpcao("x".repeat(90))).toHaveLength(80);
  });

  it("filtra: primeiro quem começa com o texto, depois quem contém", () => {
    expect(filtrarOpcoes(atividades, "p")).toEqual(["Pif paf", "Piquenique"]);
    expect(filtrarOpcoes(atividades, "e")).toEqual(["Arco e flecha", "Piquenique", "Caça ao tesouro", "Trilha sensorial"]);
    expect(filtrarOpcoes(atividades, "caca")).toEqual(["Caça ao tesouro"]);
    expect(filtrarOpcoes(atividades, "sensor")).toEqual(["Trilha sensorial"]);
    expect(filtrarOpcoes(atividades, "")).toEqual(atividades);
    expect(filtrarOpcoes(atividades, "zumba")).toEqual([]);
  });

  it("usa a grafia da lista quando já existe e só marca como nova o que não tem", () => {
    expect(opcaoExistente(atividades, "hidroginastica")).toBe("Hidroginástica");
    expect(opcaoExistente(atividades, "Zumba")).toBeNull();
    expect(ehOpcaoNova(atividades, "Zumba")).toBe(true);
    expect(ehOpcaoNova(atividades, "PIF PAF")).toBe(false);
    expect(ehOpcaoNova(atividades, "   ")).toBe(false);
  });
});
