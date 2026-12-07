import Link from "next/link";
import {
  DESTINOS_CHAMADO,
  ICONE_DESTINO,
  ROTULO_DESTINO,
  type DestinoChamado,
} from "@/lib/ambiente-equipe";

const BOTAO: Record<DestinoChamado, { rotulo: string; exemplo: string; classe: string }> = {
  ti: {
    rotulo: "Abrir chamado de TI",
    exemplo: "Computador, sistema, Wi-Fi, impressora, TV sem sinal",
    classe: "bg-[#1E293B] shadow-slate-900/20 hover:bg-[#0f172a]",
  },
  manutencao: {
    rotulo: "Abrir chamado de Manutenção",
    exemplo: "Conserto: lâmpada, cortina solta, vazamento, ar, fechadura",
    classe: "bg-[#0891b2] shadow-cyan-600/25 hover:bg-[#0e7490]",
  },
  governanca: {
    rotulo: "Abrir chamado de Governança",
    exemplo: "Arrumação e limpeza das UHs, enxoval, amenities",
    classe: "bg-[#b05a7e] shadow-[#b05a7e]/25 hover:bg-[#974568]",
  },
  zeladoria: {
    rotulo: "Abrir chamado de Zeladoria",
    exemplo: "Limpeza das áreas comuns, corredores, lixo",
    classe: "bg-[#b05a7e] shadow-[#b05a7e]/25 hover:bg-[#974568]",
  },
};

/** "TI ou de Manutenção", "TI, de Manutenção, de Governança ou de Zeladoria". */
function listaDeAreas(ordem: readonly DestinoChamado[]) {
  const nomes = ordem.map((a) => ROTULO_DESTINO[a]);
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", de ")} ou de ${nomes[nomes.length - 1]}`;
}

/**
 * Primeiro passo de abrir chamado: escolher a área. Nada vem marcado, para
 * ninguém mandar chamado de uma área para outra sem perceber.
 * Cada botão leva para `rota?tipo=<área>`, a tela do formulário.
 * (O "+ Novo chamado" do quadro não passa por aqui: abre direto na área do
 * próprio quadro.)
 */
export function EscolherArea({
  nome,
  ambientes,
  rota,
  className = "",
}: {
  nome: string;
  ambientes: readonly DestinoChamado[];
  rota: string;
  /** Altura/espaçamento do bloco, que depende da tela em volta. */
  className?: string;
}) {
  const ordem = DESTINOS_CHAMADO.filter((a) => ambientes.includes(a));
  return (
    <div className={`flex flex-col items-center justify-center text-center ${className}`}>
      <h1 className="text-xl font-bold">Olá, {nome}</h1>
      <p className="mt-0.5 text-sm text-slate-500">Abra um chamado de {listaDeAreas(ordem)}.</p>
      <div className="mt-6 grid w-full max-w-sm gap-3">
        {ordem.map((ambiente) => {
          const { rotulo, exemplo, classe } = BOTAO[ambiente];
          return (
            <Link
              key={ambiente}
              href={`${rota}?tipo=${ambiente}`}
              className={`block w-full rounded-2xl px-5 py-4 text-center text-base font-semibold text-white shadow-lg transition ${classe}`}
            >
              <span aria-hidden className="mr-1.5">
                {ICONE_DESTINO[ambiente]}
              </span>
              {rotulo}
              <span className="mt-0.5 block text-xs font-normal text-white/85">{exemplo}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
