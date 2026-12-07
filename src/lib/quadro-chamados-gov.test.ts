import { describe, expect, it } from "vitest";
import { acoesDoChamado, colunaDoChamado, lerDetalhe, ordenarChamados } from "./quadro-chamados-gov";

describe("quadro de chamados da Governança/Zeladoria", () => {
  it("põe cada situação na coluna certa", () => {
    expect(colunaDoChamado("aberta")).toBe("abertos");
    expect(colunaDoChamado("atribuida")).toBe("atribuidos");
    expect(colunaDoChamado("em_andamento")).toBe("andamento");
    expect(colunaDoChamado("concluida")).toBe("encerrados");
    expect(colunaDoChamado("cancelada")).toBe("encerrados");
  });

  it("só inicia e conclui com alguém da equipe escolhido", () => {
    expect(acoesDoChamado("aberta", false)).toMatchObject({ atribuir: true, iniciar: false, concluir: false });
    expect(acoesDoChamado("atribuida", true)).toMatchObject({ iniciar: true, concluir: true });
    expect(acoesDoChamado("em_andamento", true)).toMatchObject({ iniciar: false, concluir: true });
    expect(acoesDoChamado("concluida", true)).toMatchObject({ atribuir: false, reabrir: true });
  });

  it("alta prioridade primeiro, depois o mais antigo", () => {
    const lista = ordenarChamados([
      { id: "a", prioridade: "media", criado_em: "2026-12-01" },
      { id: "b", prioridade: "alta", criado_em: "2026-12-03" },
      { id: "c", prioridade: "media", criado_em: "2026-11-30" },
    ]);
    expect(lista.map((c) => c.id)).toEqual(["b", "c", "a"]);
  });

  it("lê o detalhe vindo do banco sem quebrar com lixo", () => {
    expect(lerDetalhe(null)).toEqual({ anexos: [], historico: [] });
    expect(
      lerDetalhe({ anexos: [{ url: "x", tipo: "foto" }, 3], historico: [{ criado_em: "t", status: "aberta" }] }),
    ).toEqual({ anexos: [{ url: "x", tipo: "foto" }], historico: [{ criado_em: "t", status: "aberta" }] });
  });
});
