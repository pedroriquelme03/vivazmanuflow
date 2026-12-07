import { describe, expect, it } from "vitest";
import {
  csvDe,
  escHtml,
  fmtDataHora,
  fmtDuracao,
  minutosEntre,
  montarHtmlRelatorio,
  nomeArquivo,
  relatorioParaLinhas,
  type RelatorioDoc,
} from "./relatorio-exportar";
import {
  montarRelatorioColaborador,
  ordenarAtividades,
  resumoPorColaborador,
  type AtividadeColaborador,
} from "./relatorio-colaborador";

const doc: RelatorioDoc = {
  titulo: "Teste <b>",
  subtitulo: "Período: 01/12/2026 a 04/12/2026",
  filtros: ["Colaborador: Zé"],
  resumo: [["Total", 2]],
  secoes: [{ titulo: "Tabela", colunas: ["A", "B"], linhas: [["x;y", 'aspas "dentro"']] }],
};

describe("relatorio-exportar", () => {
  it("escapa HTML", () => {
    expect(escHtml('<a href="x">&</a>')).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;");
    expect(montarHtmlRelatorio(doc, "agora")).toContain("Teste &lt;b&gt;");
  });

  it("CSV com ponto e vírgula e aspas dobradas", () => {
    expect(csvDe([["x;y", 'a "b"', 3, null]])).toBe('"x;y";"a ""b""";"3";""');
  });

  it("planilha leva cabeçalho, resumo e tabelas", () => {
    const linhas = relatorioParaLinhas(doc, "agora");
    expect(linhas).toContainEqual(["Total", 2]);
    expect(linhas).toContainEqual(["A", "B"]);
    expect(linhas).toContainEqual(["Gerado em agora"]);
  });

  it("formata durações e datas", () => {
    expect(fmtDuracao(45)).toBe("45min");
    expect(fmtDuracao(120)).toBe("2h");
    expect(fmtDuracao(95)).toBe("1h 35min");
    expect(fmtDuracao(null)).toBe("");
    expect(minutosEntre("2026-12-01T10:00:00Z", "2026-12-01T11:30:00Z")).toBe(90);
    expect(minutosEntre(null, "2026-12-01T11:30:00Z")).toBeNull();
    expect(fmtDataHora("2026-12-04T17:30:00Z")).toBe("04/12/2026 14:30");
  });

  it("nome de arquivo sem acento", () => {
    expect(nomeArquivo("Atividades", "João da Silva", "2026-12-01")).toBe(
      "atividades-joao-da-silva-2026-12-01",
    );
  });
});

function atividade(p: Partial<AtividadeColaborador>): AtividadeColaborador {
  return {
    id: "1",
    titulo: "Trocar lâmpada",
    status: "concluida",
    prioridade: "media",
    criado_em: "2026-12-01T10:00:00Z",
    atribuido_em: "2026-12-01T10:10:00Z",
    iniciado_em: "2026-12-01T10:30:00Z",
    concluido_em: "2026-12-01T11:00:00Z",
    sublocal: null,
    motivo_nao_conclusao: null,
    colaborador_id: "a",
    colaborador: { nome: "Ana" },
    local: { nome: "Bloco A", setor: { nome: "Hotel" } },
    propriedade: { nome: "Vivaz" },
    projeto: null,
    ...p,
  };
}

describe("relatorio-colaborador", () => {
  const itens = [
    atividade({ id: "1" }),
    atividade({ id: "2", iniciado_em: null, concluido_em: "2026-12-01T12:10:00Z" }),
    atividade({ id: "3", colaborador_id: "b", colaborador: { nome: "Bruno" }, status: "em_andamento", concluido_em: null }),
  ];

  it("soma por colaborador", () => {
    const r = resumoPorColaborador(itens);
    expect(r.map((x) => x.nome)).toEqual(["Ana", "Bruno"]);
    // 30min + (10:10→12:10 = 120min, usa a atribuição quando não há início)
    expect(r[0]).toMatchObject({ total: 2, concluidas: 2, tempoTotalMin: 150, tempoMedioMin: 75 });
    expect(r[1]).toMatchObject({ total: 1, concluidas: 0, tempoMedioMin: null });
  });

  it("documento: resumo geral + uma tabela por colaborador", () => {
    const d = montarRelatorioColaborador(itens, {
      inicio: "2026-12-01",
      fim: "2026-12-04",
      modo: "recebidas",
      filtros: [],
    });
    expect(d.secoes.map((s) => s.titulo)).toEqual([
      "Resumo por colaborador",
      "Atividades — Ana",
      "Atividades — Bruno",
    ]);
    expect(d.secoes[1].linhas[0]).toContain("Vivaz / Bloco A");
  });

  it("um colaborador só: título com o nome e sem resumo geral", () => {
    const d = montarRelatorioColaborador(itens.slice(0, 2), {
      inicio: "2026-12-01",
      fim: "2026-12-04",
      modo: "concluidas",
      filtros: [],
    });
    expect(d.titulo).toBe("Relatório de atividades — Ana");
    expect(d.secoes).toHaveLength(1);
  });

  describe("ordenarAtividades", () => {
    const lista = [
      atividade({ id: "x", criado_em: "2026-12-03T10:00:00Z", concluido_em: "2026-12-03T11:00:00Z", prioridade: "baixa", status: "concluida" }),
      atividade({ id: "y", criado_em: "2026-12-01T10:00:00Z", concluido_em: null, prioridade: "alta", status: "em_andamento" }),
      atividade({ id: "z", criado_em: "2026-12-02T10:00:00Z", concluido_em: "2026-12-05T09:00:00Z", prioridade: "media", status: "aberta", sublocal: "Apto 1" }),
    ];
    const ids = (o: Parameters<typeof ordenarAtividades>[1]) =>
      ordenarAtividades(lista, o).map((a) => a.id);

    it("padrão: abertura, mais antiga primeiro", () => {
      expect(ids(undefined)).toEqual(["y", "z", "x"]);
      expect(ids("abertura_desc")).toEqual(["x", "z", "y"]);
    });

    it("conclusão: sem conclusão vai para o fim nos dois sentidos", () => {
      expect(ids("conclusao_asc")).toEqual(["x", "z", "y"]);
      expect(ids("conclusao_desc")).toEqual(["z", "x", "y"]);
    });

    it("prioridade, status, local e tempo", () => {
      expect(ids("prioridade")).toEqual(["y", "z", "x"]);
      expect(ids("status")).toEqual(["z", "y", "x"]);
      // "Vivaz / Bloco A" < "Vivaz / Bloco A / Apto 1"; empate desfeito pela abertura
      expect(ids("local")).toEqual(["y", "x", "z"]);
      // z termina depois de x (mesmo início), y não tem tempo (fim)
      expect(ids("tempo_desc")).toEqual(["z", "x", "y"]);
    });

    it("não altera a lista original", () => {
      ordenarAtividades(lista, "abertura_desc");
      expect(lista.map((a) => a.id)).toEqual(["x", "y", "z"]);
    });
  });
});
