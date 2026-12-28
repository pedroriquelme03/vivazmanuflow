import { describe, expect, it } from "vitest";
import { conexaoCortada } from "@/lib/conexao-cortada";

describe("conexão cortada", () => {
  it("reconhece a resposta interrompida no Chrome e no React", () => {
    expect(conexaoCortada(new TypeError("network error"))).toBe(true);
    expect(conexaoCortada(new Error("Connection closed."))).toBe(true);
  });

  it("ignora outros erros", () => {
    expect(conexaoCortada(new Error("network error"))).toBe(false);
    expect(conexaoCortada(new TypeError("x is not a function"))).toBe(false);
    expect(conexaoCortada(new Error("Connection closed while saving"))).toBe(false);
    expect(conexaoCortada("network error")).toBe(false);
    expect(conexaoCortada(null)).toBe(false);
  });
});
