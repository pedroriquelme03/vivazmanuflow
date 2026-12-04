import { describe, expect, it } from "vitest";
import { acaoDeVersaoAntiga } from "@/lib/versao-antiga";
import { opcoesSentry } from "@/lib/sentry";

describe("ação de versão antiga", () => {
  it("reconhece o erro do Next pelo nome", () => {
    const erro = new Error('Server Action "00b4" was not found on the server.');
    erro.name = "UnrecognizedActionError";
    expect(acaoDeVersaoAntiga(erro)).toBe(true);
  });

  it("ignora outros erros", () => {
    expect(acaoDeVersaoAntiga(new Error("x"))).toBe(false);
    expect(acaoDeVersaoAntiga(null)).toBe(false);
    expect(acaoDeVersaoAntiga("UnrecognizedActionError")).toBe(false);
  });

  it("não vira chamado no Sentry", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = "https://abc@o1.ingest.sentry.io/1";
    const event = {
      exception: { values: [{ type: "UnrecognizedActionError", value: "x" }] },
    };
    expect(opcoesSentry().beforeSend(event as never, {} as never)).toBeNull();
  });
});
