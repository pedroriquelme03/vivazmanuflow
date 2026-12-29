import Link from "next/link";
import { exigirGovernanca } from "@/lib/governanca-acesso";
import type { GovPapel } from "@/lib/governanca";
import { GovernancaShell } from "../GovernancaShell";
import { Titulo } from "../ui";
import { AbrirFase } from "./AbrirFase";
import { CaminhoDoChecklist, Fases, Modelos, Papeis } from "./Fluxograma";

export const dynamic = "force-dynamic";

type Atalho = { href: string; rotulo: string; para: "todos" | "equipe" | "admin" };

type Bloco = { titulo: string; itens: React.ReactNode[] };

type Detalhe = {
  numero: number;
  icone: string;
  titulo: string;
  quem: string;
  blocos: Bloco[];
  atalhos: Atalho[];
};

const DETALHES: Detalhe[] = [
  {
    numero: 1,
    icone: "🧩",
    titulo: "Preparar",
    quem: "Administrador e líder",
    atalhos: [
      { href: "/governanca/admin/cadastros", rotulo: "Cadastros", para: "equipe" },
      { href: "/governanca/admin/processos", rotulo: "Gerenciar checklists", para: "equipe" },
    ],
    blocos: [
      {
        titulo: "Liberar o acesso",
        itens: [
          <>
            O administrador marca o ambiente <b>Checklist</b> na pessoa e escolhe o perfil: <b>Líder</b> ou{" "}
            <b>Aplicador</b>. Sem essa marca, a pessoa não vê o Checklist.
          </>,
          <>
            Quem usa <b>só o Checklist</b> pode ser cadastrado em <b>Cadastros › Equipe</b>: o líder cria o login só
            para os setores dele. Administrador, só o administrador cria.
          </>,
          "Quem tem mais de um ambiente troca entre Manutenção, TI e Checklist no seletor do menu.",
        ],
      },
      {
        titulo: "Cadastrar",
        itens: [
          <>
            <b>Setores</b>: cada propriedade (Vivaz, Aquamania) tem os seus. Ali se marca quem acessa cada setor — é
            isso que decide o que o líder e o aplicador enxergam.
          </>,
          <>
            <b>Locais</b>: ficam numa árvore <b>Unidade → Categoria → Tipo → Classificação → Local</b> (ex.: Vivaz →
            Hospedagem → UH Apartamento → Garden → UH 1000), com eletrônicos, mobília e patrimônio de cada um.
          </>,
          <>
            <b>Colaboradores</b>: quem é avaliado (nome e setor, sem login). Use <b>Inativo</b> em vez de remover, para
            não perder o histórico.
          </>,
        ],
      },
      {
        titulo: "Montar o checklist",
        itens: [
          <>
            Em <b>Gerenciar checklists › + Criar checklist</b>, escolha nome, setor e o modelo (<b>Checklist</b> ou{" "}
            <b>Registro</b>).
          </>,
          <>
            Em <b>Onde se aplica</b>, ligue o checklist a pontos da árvore de locais. Marque <b>Pede o local</b> quando
            quem preenche escolhe a UH ou a área.
          </>,
          <>
            Monte as <b>seções</b> (cada uma vira uma tela no celular) e as <b>perguntas</b>: tipo de resposta, peso na
            nota, obrigatória, N/A, o que cada resposta exige (foto, comentário) e condicionais.
          </>,
          <>
            Ligue <b>“Não” oferece chamado p/ manutenção</b> nas perguntas em que um problema precisa de conserto.
          </>,
          "Checklist sem perguntas ou Inativo não aparece para quem vai preencher.",
        ],
      },
    ],
  },
  {
    numero: 2,
    icone: "📱",
    titulo: "Preencher",
    quem: "Aplicador, líder ou administrador",
    atalhos: [{ href: "/governanca/nova", rotulo: "Preencher checklist", para: "todos" }],
    blocos: [
      {
        titulo: "Passo a passo",
        itens: [
          <>
            Em <b>Preencher checklist</b>, escolha a <b>propriedade</b>, o <b>setor</b> e o checklist (ou busque pelo
            nome). Cada um vê só os setores liberados para ele.
          </>,
          "Se pedir o local, escolha a UH (os botões de andar filtram) ou a área. A UH mostra 🔧 quando já tem chamado aberto.",
          "Confirme a data (já vem com hoje) e, se o checklist pedir, quem está sendo avaliado.",
          "Responda seção por seção. O botão de avançar só libera com os obrigatórios respondidos.",
          <>
            Em cada item dá para comentar e anexar foto, vídeo ou documento. Ao final, <b>Finalizar checklist</b>: quem
            preencheu, início, fim e duração ficam registrados.
          </>,
        ],
      },
      {
        titulo: "Parou no meio?",
        itens: [
          <>
            Cada seção fica salva. O checklist aparece no <b>Início</b> em <b>Em aberto agora</b>; toque para continuar.
            Dá também para <b>Pausar</b> e retomar depois.
          </>,
          <>
            O líder do setor (e o administrador) pode continuar, pausar, <b>cancelar</b> (fica no histórico) ou{" "}
            <b>excluir</b> o checklist em andamento de outra pessoa.
          </>,
        ],
      },
    ],
  },
  {
    numero: 3,
    icone: "🔧",
    titulo: "Resolver",
    quem: "Quem aplica abre · a Manutenção resolve",
    atalhos: [],
    blocos: [
      {
        titulo: "Chamado para manutenção",
        itens: [
          <>
            No “Não” de uma pergunta que oferece chamado, o app pergunta{" "}
            <b>“Deseja abrir um chamado para manutenção?”</b>. Quem aplica decide.
          </>,
          <>
            O chamado pede <b>prioridade</b>, <b>local</b> (já vem a UH), <b>o que fazer</b>, detalhes e até 5 fotos. O
            solicitante é quem está preenchendo.
          </>,
          <>
            Toque em <b>Enviar chamado para a manutenção</b> para mandar na hora. Se não enviar, ele vai junto quando o
            checklist for finalizado.
          </>,
          <>
            A situação acompanha o chamado na Manutenção: <b>Aberto</b> → <b>Manutenção trabalhando</b> →{" "}
            <b>Concluído</b>. Na tela da inspeção também dá para <b>Marcar como resolvido</b>.
          </>,
        ],
      },
    ],
  },
  {
    numero: 4,
    icone: "📊",
    titulo: "Acompanhar",
    quem: "Todos veem o Início · líder e admin veem o resto",
    atalhos: [
      { href: "/governanca", rotulo: "Início", para: "todos" },
      { href: "/governanca/admin/kanban", rotulo: "Kanban", para: "equipe" },
      { href: "/governanca/admin/relatorios", rotulo: "Relatórios", para: "admin" },
    ],
    blocos: [
      {
        titulo: "Início: o painel do dia",
        itens: [
          <>
            Finalizados hoje, em aberto agora, nota média e itens com “Não”, cada um <b>comparado com ontem</b>. O líder
            e o admin veem também os chamados que ainda estão com a manutenção.
          </>,
          "Mostra os últimos 7 dias, o resumo por setor, quem está preenchendo agora e o que foi finalizado hoje.",
          <>
            Em <b>Tempo de aplicação</b>, a média de cada checklist finalizado. Toque em um para ver quanto durou cada
            aplicação.
          </>,
          "Cada um vê o seu: administrador todos os setores, líder os setores dele, aplicador o que ele preencheu.",
        ],
      },
      {
        titulo: "Kanban e Inspeções",
        itens: [
          <>
            O <b>Kanban</b> separa: <b>Em andamento</b>, <b>Finalizado sem problema</b>, <b>Com pendência</b> (chamado
            aguardando) e <b>Pendência resolvida</b>.
          </>,
          <>
            Em <b>Inspeções</b>, a lista completa com filtros por status, setor, checklist, colaborador, quem aplicou e
            período.
          </>,
        ],
      },
      {
        titulo: "Relatórios",
        itens: [
          <>
            <b>Resumo do dia</b> (qualquer dia, com os “Não” por local), <b>Indicadores</b> (conformidade, itens mais
            reprovados, por checklist e por colaborador) e <b>Fechamento do mês</b>.
          </>,
          <>
            <b>Recreação</b>: as métricas do registro de atividades, para o admin e o líder da Recreação.
          </>,
        ],
      },
    ],
  },
];

function podeVer(para: Atalho["para"], papel: GovPapel) {
  if (para === "todos") return true;
  if (para === "admin") return papel === "admin";
  return papel !== "camareira";
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{titulo}</h2>
      {children}
    </section>
  );
}

export default async function ComoFuncionaPage() {
  const { perfil, papel } = await exigirGovernanca("/governanca/como-funciona");

  return (
    <GovernancaShell perfil={perfil} papel={papel} largo>
      <Titulo
        titulo="Como funciona"
        subtitulo="O módulo de checklists em 4 fases: preparar, preencher, resolver e acompanhar."
      />

      <AbrirFase />
      <Fases />

      <Secao titulo="Quem faz o quê">
        <Papeis />
      </Secao>

      <Secao titulo="Dois tipos de checklist">
        <Modelos />
      </Secao>

      <Secao titulo="O caminho de um checklist">
        <CaminhoDoChecklist />
      </Secao>

      <Secao titulo="Cada fase em detalhe">
        <div className="space-y-3">
          {DETALHES.map((d) => {
            const atalhos = d.atalhos.filter((a) => podeVer(a.para, papel));
            return (
              <details
                key={d.numero}
                id={`fase-${d.numero}`}
                className="group scroll-mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                  <span className="text-2xl" aria-hidden>
                    {d.icone}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold text-slate-800">
                      {d.numero}. {d.titulo}
                    </span>
                    <span className="block text-xs text-slate-500">{d.quem}</span>
                  </span>
                  <span className="text-slate-400 transition group-open:rotate-180" aria-hidden>
                    ▾
                  </span>
                </summary>
                <div className="border-t border-slate-100 px-4 pb-4 pt-3">
                  <div className="grid gap-4 md:grid-cols-2">
                    {d.blocos.map((b) => (
                      <div key={b.titulo}>
                        <h3 className="mb-1.5 text-sm font-semibold text-brand-700">{b.titulo}</h3>
                        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                          {b.itens.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                  {atalhos.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {atalhos.map((a) => (
                        <Link
                          key={a.href}
                          href={a.href}
                          className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                        >
                          Ir para {a.rotulo} →
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </Secao>
    </GovernancaShell>
  );
}
