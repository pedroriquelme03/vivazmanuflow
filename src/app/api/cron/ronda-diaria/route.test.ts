/**
 * Caminho inteiro do e-mail das 8h: a chamada da Vercel, a leitura do banco e o envio.
 * Banco e Resend são simulados na rede; nada sai de verdade.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const RONDA = {
  id: "11111111-1111-4111-8111-111111111111",
  status: "finalizada",
  criado_em: "2026-12-30T03:22:00+00:00",
  finalizada_em: "2026-12-30T05:09:00+00:00",
  data_referencia: "2026-12-29",
  identificacao: null,
  tipo: null,
  relatorio_token: "22222222-2222-4222-8222-222222222222",
  gov_acomodacoes: null,
  gov_camareiras: null,
  usuarios: { nome: "SILVANO BUENO", email: "s@exemplo.com" },
  gov_processos: { nome: "RONDA OPERACIONAL", emails_relatorio: ["dona@exemplo.com"], copia_aplicador: false },
};
const resposta = (texto: string, valor: string) => ({
  secao_nome: "GERADOR", secao_ordem: 1, pergunta_ordem: 1, pergunta_grupo: null, pergunta_texto: texto,
  pergunta_tipo: "sim_nao", pergunta_peso: 1, resposta: valor, valor: null, comentario: null, anexo_url: null, gov_planos_acao: [],
});

type Banco = { gov_processos: unknown[]; gov_inspecoes: unknown[]; gov_respostas: unknown[] };
let banco: Banco;
let bancoFora: boolean;
let enviados: { para: string[]; assunto: string; texto: string; chave: string | null }[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-30T11:05:00Z") });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("CRON_SECRET", "segredo");
  vi.stubEnv("RESEND_API_KEY", "re_teste");
  vi.stubEnv("EMAIL_REMETENTE", "Teste <teste@exemplo.com>");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://banco.exemplo");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave");
  bancoFora = false;
  enviados = [];
  banco = {
    gov_processos: [{ id: "p1", emails_relatorio: ["dona@exemplo.com"] }, { id: "p2", emails_relatorio: [] }],
    gov_inspecoes: [RONDA],
    gov_respostas: [resposta("O painel está ligado?", "sim"), resposta("O óleo está no nível?", "nao")],
  };
  vi.stubGlobal("fetch", async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    if (url.host === "api.resend.com") {
      const corpo = JSON.parse(String(init?.body));
      enviados.push({ para: corpo.to, assunto: corpo.subject, texto: corpo.text, chave: new Headers(init?.headers).get("Idempotency-Key") });
      return Response.json({ id: "e1" });
    }
    if (bancoFora) return Response.json({ message: "fora do ar" }, { status: 400 });
    const tabela = url.pathname.split("/").pop() as keyof Banco;
    return Response.json(banco[tabela]);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const chamar = (senha = "segredo") =>
  GET(new Request("https://site.exemplo/api/cron/ronda-diaria", { headers: { authorization: `Bearer ${senha}` } }));

describe("GET /api/cron/ronda-diaria", () => {
  it("ronda feita: manda um e-mail com o resumo e o link", async () => {
    const r = await chamar();
    expect(await r.json()).toEqual({ ok: true, dia: "2026-12-29", situacao: "feita", atrasadas: 0 });
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ para: ["dona@exemplo.com"], chave: "ronda-diaria-2026-12-29" });
    expect(enviados[0].assunto).toContain("foi feita");
    expect(enviados[0].texto).toContain("O óleo está no nível?");
    expect(enviados[0].texto).toContain(`/relatorio/${RONDA.relatorio_token}`);
  });
  it("ninguém fez: avisa que não foi feita", async () => {
    banco.gov_inspecoes = [];
    expect((await (await chamar()).json()).situacao).toBe("nao_feita");
    expect(enviados[0].assunto).toContain("não foi feita");
  });
  it("banco fora do ar: dá erro e não manda 'não foi feita' por engano", async () => {
    bancoFora = true;
    expect((await chamar()).status).toBe(502);
    expect(enviados).toEqual([]);
  });
  it("checklist sem e-mail cadastrado: não envia", async () => {
    banco.gov_processos = [{ id: "p1", emails_relatorio: [] }];
    expect((await (await chamar()).json()).situacao).toBe("sem_destinatario");
    expect(enviados).toEqual([]);
  });
  it("sem a senha certa, ou sem CRON_SECRET na Vercel, recusa", async () => {
    expect((await chamar("errada")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await chamar("")).status).toBe(401);
    expect(enviados).toEqual([]);
  });
});
