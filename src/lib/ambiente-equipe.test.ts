import { describe, expect, it } from "vitest";
import {
  ambienteEscolhido,
  ambientesDoPapel,
  listaAmbientes,
  painelEscolhido,
  paineisDoUsuario,
  pessoaDoAmbiente,
  recursoAmbienteAusente,
} from "@/lib/ambiente-equipe";

describe("paineisDoUsuario", () => {
  it("lista os chamados marcados e o Checklist por último", () => {
    expect(paineisDoUsuario(["checklist", "ti"])).toEqual(["ti", "checklist"]);
    expect(paineisDoUsuario(["checklist"])).toEqual(["checklist"]);
    expect(paineisDoUsuario(null)).toEqual(["manutencao"]);
  });

  it("o seletor só escolhe painel marcado", () => {
    expect(painelEscolhido(["manutencao", "checklist"], "checklist")).toBe("checklist");
    expect(painelEscolhido(["manutencao"], "checklist")).toBe("manutencao");
    expect(painelEscolhido([], "ti")).toBeNull();
  });
});

describe("listaAmbientes", () => {
  it("quem não tem o campo fica na manutenção", () => {
    expect(listaAmbientes(undefined)).toEqual(["manutencao"]);
  });

  it("quem só tem Checklist não entra em quadro de chamados", () => {
    expect(listaAmbientes(["checklist"])).toEqual([]);
    expect(listaAmbientes(["ti", "checklist"])).toEqual(["ti"]);
  });

  it("aceita os dois sem repetir", () => {
    expect(listaAmbientes(["ti", "manutencao", "ti"])).toEqual([
      "ti",
      "manutencao",
    ]);
  });
});

describe("recursoAmbienteAusente", () => {
  it("reconhece a função que ainda não foi criada no banco", () => {
    expect(
      recursoAmbienteAusente(
        "Could not find the function public.admin_definir_ambientes in the schema cache",
      ),
    ).toBe(true);
    expect(
      recursoAmbienteAusente(
        "Could not find the function public.marcar_ambiente_demanda in the schema cache",
      ),
    ).toBe(true);
  });

  it("não esconde um erro real de validação", () => {
    expect(recursoAmbienteAusente("Marque Manutenção, TI ou os dois")).toBe(
      false,
    );
  });
});

describe("pessoaDoAmbiente", () => {
  it("colaborador de manutenção não entra na lista de TI", () => {
    expect(pessoaDoAmbiente(["manutencao"], "ti")).toBe(false);
    expect(pessoaDoAmbiente(["ti"], "ti")).toBe(true);
    expect(pessoaDoAmbiente(["manutencao", "ti"], "ti")).toBe(true);
  });
});

describe("ambienteEscolhido", () => {
  it("com um ambiente só ignora o cookie", () => {
    expect(ambienteEscolhido(["ti"], "manutencao")).toBe("ti");
  });

  it("com os dois usa o cookie", () => {
    expect(ambienteEscolhido(["manutencao", "ti"], "ti")).toBe("ti");
  });

  it("sem cookie começa na manutenção", () => {
    expect(ambienteEscolhido(["manutencao", "ti"], undefined)).toBe(
      "manutencao",
    );
  });
});

describe("ambientesDoPapel", () => {
  it("líder que já está só na manutenção continua só nela", () => {
    expect(ambientesDoPapel("lider", ["manutencao"])).toEqual(["manutencao"]);
  });

  it("líder marcado em TI entra no TI", () => {
    expect(ambientesDoPapel("lider", ["ti"])).toEqual(["ti"]);
    expect(ambientesDoPapel("lider", ["manutencao", "ti"])).toEqual([
      "manutencao",
      "ti",
    ]);
  });

  it("admin e colaborador seguem o que está marcado", () => {
    expect(ambientesDoPapel("admin", ["manutencao", "ti"])).toEqual([
      "manutencao",
      "ti",
    ]);
    expect(ambientesDoPapel("colaborador", ["ti"])).toEqual(["ti"]);
  });
});

describe("destinos de chamado", () => {
  it("lê os quatro destinos e recusa o resto", async () => {
    const { lerDestino } = await import("@/lib/ambiente-equipe");
    expect(lerDestino("governanca")).toBe("governanca");
    expect(lerDestino("zeladoria")).toBe("zeladoria");
    expect(lerDestino("ti")).toBe("ti");
    expect(lerDestino("checklist")).toBeNull();
    expect(lerDestino(undefined)).toBeNull();
  });

  it("Governança e Zeladoria têm quadro no Checklist", async () => {
    const { ehQuadroChecklist, paraDestino } = await import("@/lib/ambiente-equipe");
    expect(ehQuadroChecklist("zeladoria")).toBe(true);
    expect(ehQuadroChecklist("manutencao")).toBe(false);
    expect(paraDestino("governanca")).toBe("para a Governança");
  });

  it("os painéis de /lider continuam só Manutenção e TI", () => {
    expect(listaAmbientes(["governanca", "zeladoria"] as string[])).toEqual(["manutencao"]);
  });
});
