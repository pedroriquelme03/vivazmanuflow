import { afterEach, describe, expect, it, vi } from "vitest";
import { emailConfigurado, enviarEmail } from "./email-envio";

const msg = { para: ["a@vivaz.com.br"], assunto: "Assunto", texto: "oi", html: "<p>oi</p>" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("enviarEmail (Resend)", () => {
  it("sem chave ou remetente, não está configurado e não envia", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_REMETENTE", "");
    expect(emailConfigurado()).toBe(false);
    await expect(enviarEmail(msg)).rejects.toThrow("não foi configurado");
  });

  it("chama a API com a chave, o remetente e a chave de envio único", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_teste");
    vi.stubEnv("EMAIL_REMETENTE", "Checklist <c@vivaz.com.br>");
    const fetchFalso = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "123" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchFalso);

    await expect(enviarEmail({ ...msg, idUnico: "relatorio-auto-1" })).resolves.toEqual({ id: "123" });
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_teste", "Idempotency-Key": "relatorio-auto-1" });
    expect(JSON.parse(init.body)).toMatchObject({ from: "Checklist <c@vivaz.com.br>", to: ["a@vivaz.com.br"], subject: "Assunto" });
  });

  it("mostra o motivo quando o Resend recusa", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_teste");
    vi.stubEnv("EMAIL_REMETENTE", "c@vivaz.com.br");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "The domain is not verified" }), { status: 403 })),
    );
    await expect(enviarEmail(msg)).rejects.toThrow("Resend recusou (403): The domain is not verified");
  });
});
