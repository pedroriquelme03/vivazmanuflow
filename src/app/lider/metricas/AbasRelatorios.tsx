import Link from "next/link";

/** Abas da tela de Relatórios da manutenção. */
export function AbasRelatorios({ ativa }: { ativa: "indicadores" | "colaborador" }) {
  const abas = [
    { id: "indicadores", rotulo: "Indicadores", href: "/lider/metricas" },
    { id: "colaborador", rotulo: "Atividades por colaborador", href: "/lider/metricas/colaborador" },
  ] as const;
  return (
    <nav className="mb-4 flex gap-1 border-b border-slate-200 print:hidden">
      {abas.map((a) => (
        <Link
          key={a.id}
          href={a.href}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
            a.id === ativa
              ? "border-brand-600 text-brand-700"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
}
