import { describe, expect, it } from "vitest";
import {
  combinaBusca,
  dataCurta,
  normalizarIdeia,
  ordenarIdeias,
  progressoInfo,
  separarTags,
  situacaoPrazo,
} from "./ideias-ti";

const base = normalizarIdeia({
  id: "1",
  titulo: "Novo Wi-Fi",
  tipo: "melhoria",
  status: "ideia",
  prioridade: "media",
  informacoes: [{ texto: "Orçamento", ok: true }, { texto: "Planta", ok: false }, { lixo: 1 }],
  topicos: [{ titulo: "Antenas", texto: "Trocar as do bloco B" }, null],
  tags: ["rede"],
  criador: { nome: "Ulisses" },
  criado_em: "2026-12-01T10:00:00Z",
  atualizado_em: "2026-12-01T10:00:00Z",
});

describe("normalizarIdeia", () => {
  it("limpa jsonb solto e valores inválidos", () => {
    const i = normalizarIdeia({ id: "x", titulo: "t", tipo: "??", status: 3, informacoes: "nada" });
    expect(i.tipo).toBe("novo");
    expect(i.status).toBe("ideia");
    expect(i.prioridade).toBe("media");
    expect(i.informacoes).toEqual([]);
    expect(i.topicos).toEqual([]);
  });

  it("mantém itens válidos e o nome de quem criou", () => {
    expect(base.informacoes).toHaveLength(2);
    expect(base.topicos).toEqual([{ titulo: "Antenas", texto: "Trocar as do bloco B" }]);
    expect(base.criado_por_nome).toBe("Ulisses");
  });
});

describe("separarTags", () => {
  it("separa, tira # e não repete", () => {
    expect(separarTags("erp, #Wi-Fi ;  ERP\nrede,")).toEqual(["erp", "Wi-Fi", "rede"]);
  });
});

describe("progressoInfo", () => {
  it("conta itens feitos", () => {
    expect(progressoInfo(base.informacoes)).toEqual({ feitos: 1, total: 2, pct: 50 });
    expect(progressoInfo([])).toBeNull();
  });
});

describe("combinaBusca", () => {
  it("acha em tópicos e sem acento", () => {
    expect(combinaBusca(base, "antenas")).toBe(true);
    expect(combinaBusca(base, "orcamento")).toBe(true);
    expect(combinaBusca(base, "impressora")).toBe(false);
    expect(combinaBusca(base, "  ")).toBe(true);
  });
});

describe("ordenarIdeias", () => {
  it("fixada primeiro, depois prioridade", () => {
    const alta = { ...base, id: "a", prioridade: "alta" as const };
    const fixa = { ...base, id: "f", prioridade: "baixa" as const, fixada: true };
    expect(ordenarIdeias([base, alta, fixa]).map((i) => i.id)).toEqual(["f", "a", "1"]);
  });
});

describe("situacaoPrazo", () => {
  it("atrasada só enquanto não concluiu", () => {
    expect(situacaoPrazo({ data_prevista: "2026-11-01", status: "andamento" }, "2026-12-02")).toBe("atrasada");
    expect(situacaoPrazo({ data_prevista: "2026-11-01", status: "concluida" }, "2026-12-02")).toBe("ok");
    expect(situacaoPrazo({ data_prevista: "2026-12-10", status: "ideia" }, "2026-12-02")).toBe("no_prazo");
    expect(situacaoPrazo({ data_prevista: null, status: "ideia" }, "2026-12-02")).toBeNull();
  });
});

describe("dataCurta", () => {
  it("formata", () => {
    expect(dataCurta("2026-12-02")).toBe("02/12/26");
    expect(dataCurta(null)).toBe("");
  });
});
