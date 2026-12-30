import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { formatDataHora } from "./governanca";

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => vi.unstubAllEnvs());

it("mostra a hora de Brasília mesmo com o servidor em UTC", () => {
  expect(formatDataHora("2026-12-26T00:22:29Z")).toBe("25/12/2026, 21:22");
});
