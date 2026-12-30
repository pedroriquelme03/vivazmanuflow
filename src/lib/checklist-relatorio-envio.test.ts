import { describe, expect, it } from "vitest";
import {
  linkRelatorioValido,
  localDaInspecao,
  mensagemRelatorio,
  montarRelatorioChecklist,
  tokenValido,
  urlRelatorio,
} from "./checklist-relatorio-dados";
import { destinatariosAutomaticos, emailRelatorio, lerEmails } from "./checklist-relatorio-email";
import { montarHtmlChecklist, resumirChecklist } from "./checklist-relatorio-pdf";

const insp = {
  criado_em: "2026-12-08T11:00:00Z",
  finalizada_em: "2026-12-08T11:20:00Z",
  data_referencia: "2026-12-08",
  identificacao: null,
  gov_acomodacoes: { numero: "101", tipo: "apartamento" },
  gov_camareiras: { nome: "Ana" },
  usuarios: { nome: "Gabriel" },
  gov_processos: { nome: "Ronda Diária Noturna" },
};

const resposta = (secao: string, ordem: number, extra: Record<string, unknown> = {}) => ({
  secao_nome: secao,
  secao_ordem: ordem,
  pergunta_ordem: 1,
  pergunta_grupo: null,
  pergunta_texto: `Item ${secao}`,
  pergunta_tipo: "sim_nao",
  pergunta_peso: 1,
  resposta: "sim",
  valor: null,
  comentario: null,
  anexo_url: null,
  gov_planos_acao: [] as { o_que_fazer: string; fotos: string[] | null }[],
  ...extra,
});

describe("montarRelatorioChecklist", () => {
  it("junta fotos do item e dos chamados, documentos viram anexo e horários em Brasília", () => {
    const r = montarRelatorioChecklist(
      insp,
      [
        resposta("WC", 2, { resposta: "nao", anexo_url: "https://x/a.jpg", gov_planos_acao: [{ o_que_fazer: "Trocar", fotos: ["https://x/b.jpg"] }] }),
        resposta("Quarto", 1, { anexo_url: "https://x/nota.pdf" }),
      ],
      (p) => `Manutenção: ${p.o_que_fazer}`,
    );
    expect(r.local).toBe("UH 101");
    expect(r.inicio).toBe("08/12/2026 08:00");
    expect(r.duracao).toBe("20 min");
    expect(r.itens.map((i) => i.area)).toEqual(["Quarto", "WC"]);
    expect(r.itens[0].anexos).toEqual(["https://x/nota.pdf"]);
    expect(r.itens[1].imagens).toEqual(["https://x/a.jpg", "https://x/b.jpg"]);
    expect(r.itens[1].chamados).toEqual(["Manutenção: Trocar"]);
  });

  it("área não leva o prefixo UH", () => {
    expect(localDaInspecao({ gov_acomodacoes: { numero: "Piscina", tipo: "area" } })).toBe("Piscina");
    expect(localDaInspecao({ gov_acomodacoes: null })).toBeNull();
  });
});

describe("link do relatório", () => {
  it("vale 30 dias depois de finalizar, e só finalizado", () => {
    const fim = { status: "finalizada", finalizada_em: "2026-12-01T12:00:00Z" };
    expect(linkRelatorioValido(fim, new Date("2026-12-31T11:00:00Z"))).toBe(true);
    expect(linkRelatorioValido(fim, new Date("2027-01-01T12:00:01Z"))).toBe(false);
    expect(linkRelatorioValido({ status: "em_andamento", finalizada_em: null })).toBe(false);
  });

  it("só aceita código no formato certo", () => {
    expect(tokenValido("0b6f2d1e-9c3a-4f5b-8a7d-1e2f3a4b5c6d")).toBe(true);
    expect(tokenValido("../etc")).toBe(false);
    expect(urlRelatorio("https://site.app/", "abc")).toBe("https://site.app/relatorio/abc");
  });

  it("mensagem do WhatsApp traz o checklist, a nota e o link", () => {
    const m = mensagemRelatorio({ checklist: "Ronda", local: null, data: "08/12/2026", percentual: 90 }, "https://l");
    expect(m).toContain("Ronda");
    expect(m).toContain("Aprovação geral: 90%");
    expect(m).toContain("https://l");
  });
});

describe("lerEmails", () => {
  it("separa por vírgula, ponto e vírgula, espaço e linha, sem repetidos", () => {
    expect(lerEmails("A@vivaz.com.br, b@vivaz.com.br;a@vivaz.com.br\nc@x.com")).toEqual({
      validos: ["a@vivaz.com.br", "b@vivaz.com.br", "c@x.com"],
      invalidos: [],
    });
  });

  it("aponta o que não é e-mail", () => {
    expect(lerEmails("fulano, b@x.com").invalidos).toEqual(["fulano"]);
    expect(lerEmails("").validos).toEqual([]);
  });
});

describe("emailRelatorio", () => {
  it("tem o resumo, as áreas e o link, com o texto escapado", () => {
    const r = montarRelatorioChecklist(
      { ...insp, gov_processos: { nome: "Ronda <Noturna>" } },
      [resposta("Portaria", 1), resposta("Piscina", 2, { resposta: "nao" })],
      () => "",
    );
    const e = emailRelatorio(r, resumirChecklist(r.itens), "https://site/relatorio/x");
    expect(e.assunto).toBe("Relatório do checklist: Ronda <Noturna> · UH 101 (08/12/2026)");
    expect(e.html).toContain("Ronda &lt;Noturna&gt;");
    expect(e.html).toContain('href="https://site/relatorio/x"');
    expect(e.texto).toContain("Aprovação geral: 50%");
    expect(e.texto).toContain("- Piscina: 0% (reprovada)");
  });
});

describe("página do link", () => {
  it("abre com botão Baixar PDF e sem imprimir sozinha", () => {
    const r = montarRelatorioChecklist(insp, [resposta("A", 1)], () => "");
    const pagina = montarHtmlChecklist(r, "agora", false);
    expect(pagina).toContain("Baixar PDF");
    expect(pagina).not.toContain("window.onload");
    expect(montarHtmlChecklist(r, "agora")).toContain("window.onload");
  });
});

describe("destinatariosAutomaticos", () => {
  it("a Ronda Operacional não manda na hora para a lista (vai no e-mail das 8h)", () => {
    const ronda = { nome: "RONDA OPERACIONAL", emails_relatorio: ["a@x.com"], copia_aplicador: false };
    expect(destinatariosAutomaticos(ronda, "eu@x.com")).toEqual([]);
    expect(destinatariosAutomaticos({ ...ronda, copia_aplicador: true }, "eu@x.com")).toEqual(["eu@x.com"]);
  });
  it("só os e-mails do modelo quando a cópia está desligada", () => {
    expect(destinatariosAutomaticos({ emails_relatorio: ["a@x.com"], copia_aplicador: false }, "eu@x.com")).toEqual(["a@x.com"]);
  });

  it("inclui quem aplicou quando o modelo pede, sem repetir", () => {
    expect(destinatariosAutomaticos({ emails_relatorio: ["a@x.com", "EU@x.com"], copia_aplicador: true }, "eu@x.com")).toEqual([
      "a@x.com",
      "eu@x.com",
    ]);
    expect(destinatariosAutomaticos({ emails_relatorio: [], copia_aplicador: true }, "eu@x.com")).toEqual(["eu@x.com"]);
  });

  it("ninguém recebe sem e-mail no modelo e sem cópia (ou sem e-mail no cadastro)", () => {
    expect(destinatariosAutomaticos({ emails_relatorio: [], copia_aplicador: false }, "eu@x.com")).toEqual([]);
    expect(destinatariosAutomaticos({ emails_relatorio: [], copia_aplicador: true }, null)).toEqual([]);
    expect(destinatariosAutomaticos(null, "eu@x.com")).toEqual([]);
  });
});
