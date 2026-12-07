import { describe, expect, it } from "vitest";
import { chamadoPendente, situacaoChamado } from "./checklist-chamado";

describe("situação do chamado do checklist", () => {
  it("segue o status da Manutenção", () => {
    expect(situacaoChamado("aberta", true)).toBe("aberto");
    expect(situacaoChamado("atribuida", true)).toBe("andamento");
    expect(situacaoChamado("em_andamento", true)).toBe("andamento");
    expect(situacaoChamado("aguardando_validacao", true)).toBe("andamento");
    expect(situacaoChamado("concluida", true)).toBe("concluido");
    expect(situacaoChamado("cancelada", true)).toBe("cancelado");
  });

  it("sem chamado: não enviado, ou concluído se resolveram no checklist", () => {
    expect(situacaoChamado(null, false)).toBe("nao_enviado");
    expect(situacaoChamado(null, false, true)).toBe("concluido");
    // Tem o link do chamado mas o status não veio: conta como aberto.
    expect(situacaoChamado(undefined, true)).toBe("aberto");
    expect(situacaoChamado(undefined, true, true)).toBe("concluido");
  });

  it("pendente é o que ainda depende da manutenção", () => {
    expect(chamadoPendente("aberto")).toBe(true);
    expect(chamadoPendente("andamento")).toBe(true);
    expect(chamadoPendente("concluido")).toBe(false);
    expect(chamadoPendente("nao_enviado")).toBe(false);
  });
});

describe("rotuloSituacao e resumoPorDestino", () => {
  it("fala o setor que recebeu", async () => {
    const { rotuloSituacao } = await import("./checklist-chamado");
    expect(rotuloSituacao("aberto", "governanca")).toBe("Aberto na Governança");
    expect(rotuloSituacao("andamento", "zeladoria")).toBe("Zeladoria trabalhando");
    expect(rotuloSituacao("concluido", null)).toBe("Concluído pela Manutenção");
  });

  it("conta os chamados por setor", async () => {
    const { resumoPorDestino } = await import("./checklist-chamado");
    expect(resumoPorDestino([])).toBe("");
    expect(resumoPorDestino(["governanca"])).toBe("1 para a Governança");
    expect(resumoPorDestino(["manutencao", "zeladoria", "manutencao", "ti"])).toBe(
      "1 para a TI, 2 para a Manutenção e 1 para a Zeladoria",
    );
  });
});
