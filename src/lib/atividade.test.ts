import { describe, expect, it } from "vitest";
import {
  dispositivoCurto,
  duracaoSessao,
  formatarDuracao,
  periodoDoFiltro,
  nomeDaTela,
  resumoPorPessoa,
  sessaoOnline,
  telaRegistravel,
  type SessaoUso,
} from "./atividade";

describe("nomeDaTela", () => {
  it("usa o prefixo mais específico", () => {
    expect(nomeDaTela("/lider/metricas?periodo=7")).toBe("Métricas");
    expect(nomeDaTela("/lider")).toBe("Quadro de chamados");
    expect(nomeDaTela("/admin/logs")).toBe("Logs de uso");
    expect(nomeDaTela("/admin")).toBe("Cadastros");
    expect(nomeDaTela("/governanca/inspecao/abc-123")).toBe("Checklist");
  });

  it("não confunde prefixo parcial e devolve o caminho se não conhece", () => {
    expect(nomeDaTela("/liderx")).toBe("/liderx");
    expect(nomeDaTela("/lider/")).toBe("Quadro de chamados");
  });
});

describe("telaRegistravel", () => {
  it("ignora entrada, login e telas públicas", () => {
    expect(telaRegistravel("/")).toBe(false);
    expect(telaRegistravel("/login?next=/admin")).toBe(false);
    expect(telaRegistravel("/acompanhar/abc")).toBe(false);
    expect(telaRegistravel("/lider")).toBe(true);
  });
});

describe("dispositivoCurto", () => {
  it("reconhece celular e computador", () => {
    expect(
      dispositivoCurto(
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36",
      ),
    ).toBe("Celular · Chrome");
    expect(
      dispositivoCurto(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 Edg/120.0",
      ),
    ).toBe("Computador · Edge");
    expect(
      dispositivoCurto("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1"),
    ).toBe("Celular · Safari");
  });
});

describe("formatarDuracao", () => {
  it("mostra minutos e horas", () => {
    expect(formatarDuracao(30_000)).toBe("menos de 1 min");
    expect(formatarDuracao(5 * 60_000)).toBe("5 min");
    expect(formatarDuracao(65 * 60_000)).toBe("1 h 5 min");
    expect(formatarDuracao(120 * 60_000)).toBe("2 h");
  });
});

const base: SessaoUso = {
  id: "s1",
  usuario_id: "u1",
  usuario_nome: "Ana",
  inicio: "2026-12-04T10:00:00.000Z",
  ultimo_sinal: "2026-12-04T10:10:00.000Z",
  fim: null,
  dispositivo: null,
  pagina_atual: null,
};

describe("duracaoSessao", () => {
  it("soma um minuto quando não houve logout", () => {
    expect(duracaoSessao(base)).toBe(11 * 60_000);
  });
  it("usa o fim quando a pessoa saiu", () => {
    expect(duracaoSessao({ ...base, fim: "2026-12-04T10:10:30.000Z" })).toBe(10.5 * 60_000);
  });
});

describe("sessaoOnline / resumoPorPessoa", () => {
  const agora = Date.parse("2026-12-04T10:11:00.000Z");

  it("está online até 2 min depois do último sinal", () => {
    expect(sessaoOnline(base, agora)).toBe(true);
    expect(sessaoOnline(base, agora + 5 * 60_000)).toBe(false);
    expect(sessaoOnline({ ...base, fim: base.ultimo_sinal }, agora)).toBe(false);
  });

  it("junta acessos e ações por pessoa, online primeiro", () => {
    const sessoes: SessaoUso[] = [
      { ...base, id: "a", ultimo_sinal: "2026-12-04T09:00:00.000Z", inicio: "2026-12-04T08:59:00.000Z" },
      base,
      { ...base, id: "c", usuario_id: "u2", usuario_nome: "Bia", inicio: "2026-12-03T10:00:00.000Z", ultimo_sinal: "2026-12-03T10:00:00.000Z" },
    ];
    const logs = [
      { usuario_id: "u1", tipo: "acao" },
      { usuario_id: "u1", tipo: "pagina" },
      { usuario_id: "u2", tipo: "acao" },
      { usuario_id: "u2", tipo: "acao" },
    ];
    const r = resumoPorPessoa(sessoes, logs, agora);
    expect(r.map((p) => p.nome)).toEqual(["Ana", "Bia"]);
    expect(r[0]).toMatchObject({ acessos: 2, acoes: 1, online: true, ultimoAcesso: base.ultimo_sinal });
    expect(r[0].tempoMs).toBe(13 * 60_000);
    expect(r[1]).toMatchObject({ acessos: 1, acoes: 2, online: false });
  });
});

describe("resumoPorPessoa com a equipe", () => {
  it("mostra quem não entrou no fim, sem último acesso", () => {
    const r = resumoPorPessoa([base], [], Date.parse(base.ultimo_sinal), [
      { id: "u9", nome: "Zé" },
      { id: "u1", nome: "Ana" },
      { id: "u8", nome: "Bia" },
    ]);
    expect(r.map((p) => [p.nome, p.acessos, p.ultimoAcesso])).toEqual([
      ["Ana", 1, base.ultimo_sinal],
      ["Bia", 0, null],
      ["Zé", 0, null],
    ]);
  });
});

describe("periodoDoFiltro", () => {
  const agora = Date.parse("2026-12-04T15:00:00.000Z");

  it("usa os últimos 7 dias por padrão e aceita os botões", () => {
    expect(periodoDoFiltro({}, agora)).toMatchObject({ dias: 7, ateIso: null, desdeIso: "2026-11-27T15:00:00.000Z" });
    expect(periodoDoFiltro({ dias: "30" }, agora).dias).toBe(30);
    expect(periodoDoFiltro({ dias: "999" }, agora).dias).toBe(7);
  });

  it("datas valem o dia inteiro no horário de Brasília e trocam se vierem invertidas", () => {
    const p = periodoDoFiltro({ de: "2026-12-03", ate: "2026-12-01" }, agora);
    expect(p).toMatchObject({
      dias: null,
      de: "2026-12-01",
      ate: "2026-12-03",
      desdeIso: "2026-12-01T03:00:00.000Z",
      ateIso: "2026-12-04T02:59:59.999Z",
    });
  });

  it("ignora data inválida e aceita só uma das pontas", () => {
    expect(periodoDoFiltro({ de: "ontem" }, agora).dias).toBe(7);
    expect(periodoDoFiltro({ ate: "2026-12-02" }, agora)).toMatchObject({ dias: null, de: null, ateIso: "2026-12-03T02:59:59.999Z" });
  });
});
