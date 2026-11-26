import { describe, expect, it } from "vitest";
import { ehRegistro, modeloDo, mover, novasOrdens, pessoaPadrao, pessoasDoSetor } from "./checklist-modelo";

describe("modelo", () => {
  it("sem modelo (ou estranho) é checklist", () => {
    expect(modeloDo({ modelo: "registro" })).toBe("registro");
    expect(modeloDo({ modelo: null })).toBe("checklist");
    expect(modeloDo(undefined)).toBe("checklist");
    expect(ehRegistro({ modelo: "x" })).toBe(false);
  });
});

describe("pessoas do setor", () => {
  const equipe = [
    { nome: "Carla", setor_id: "rec" },
    { nome: "Bruno", setor_id: "rec", usuario_id: "u-bruno" },
    { nome: "carla", setor_id: "rec" },
    { nome: "Inativo", setor_id: "rec", ativo: false },
    { nome: "Ana", setor_id: "gov" },
  ];

  it("só do setor pedido, ativos, sem repetir e em ordem", () => {
    expect(pessoasDoSetor(equipe, "rec")).toEqual(["Bruno", "Carla"]);
    expect(pessoasDoSetor(equipe, "gov")).toEqual(["Ana"]);
    expect(pessoasDoSetor(equipe, null)).toEqual([]);
  });

  it("quem preenche vem marcado se estiver na lista (pela conta ou pelo nome)", () => {
    expect(pessoaPadrao({ id: "u-bruno", nome: "Bruno S." }, equipe, "rec")).toBe("Bruno");
    expect(pessoaPadrao({ id: "x", nome: "CARLA" }, equipe, "rec")).toBe("Carla");
    expect(pessoaPadrao({ id: "x", nome: "Ana" }, equipe, "rec")).toBe("");
  });
});

describe("mover e novasOrdens", () => {
  const lista = [
    { id: "a", ordem: 1 },
    { id: "b", ordem: 2 },
    { id: "c", ordem: 3 },
    { id: "d", ordem: 4 },
  ];

  it("leva o item para a posição pedida", () => {
    expect(mover(lista, 3, 1).map((x) => x.id)).toEqual(["a", "d", "b", "c"]);
    expect(mover(lista, 0, 9).map((x) => x.id)).toEqual(["b", "c", "d", "a"]);
    expect(mover(lista, 2, 2)).toEqual(lista);
  });

  it("só regrava quem mudou de lugar", () => {
    expect(novasOrdens(mover(lista, 3, 1))).toEqual([
      { id: "d", ordem: 2 },
      { id: "b", ordem: 3 },
      { id: "c", ordem: 4 },
    ]);
    expect(novasOrdens(lista)).toEqual([]);
  });
});
