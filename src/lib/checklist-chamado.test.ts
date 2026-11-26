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
