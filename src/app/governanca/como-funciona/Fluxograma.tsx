// ---- Partes visuais do "Como funciona" ----
// No celular tudo desce em coluna; em telas maiores os passos ficam lado a lado.

type Fase = { numero: number; icone: string; titulo: string; quem: string; texto: string; cor: string };

const FASES: Fase[] = [
  {
    numero: 1,
    icone: "🧩",
    titulo: "Preparar",
    quem: "Admin e líder",
    texto: "Libera o acesso, cadastra setores, locais e pessoas e monta o checklist.",
    cor: "border-slate-200 bg-slate-50",
  },
  {
    numero: 2,
    icone: "📱",
    titulo: "Preencher",
    quem: "Quem aplica",
    texto: "Escolhe o checklist, o local e responde seção por seção pelo celular.",
    cor: "border-brand-200 bg-brand-50",
  },
  {
    numero: 3,
    icone: "🔧",
    titulo: "Resolver",
    quem: "Manutenção",
    texto: "Cada “Não” pode virar um chamado. A Manutenção recebe e resolve.",
    cor: "border-amber-200 bg-amber-50",
  },
  {
    numero: 4,
    icone: "📊",
    titulo: "Acompanhar",
    quem: "Líder e admin",
    texto: "Painel do dia no Início, Kanban, lista de inspeções e relatórios.",
    cor: "border-emerald-200 bg-emerald-50",
  },
];

/** As 4 fases do módulo, em cartões ligados por setas. */
export function Fases() {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="As quatro fases do checklist">
      {FASES.map((f, i) => (
        <li key={f.numero} className="relative">
          <a
            href={`#fase-${f.numero}`}
            className={`flex h-full flex-col rounded-2xl border p-4 transition hover:shadow-md ${f.cor}`}
          >
            <span className="flex items-center gap-2">
              <span className="text-2xl" aria-hidden>
                {f.icone}
              </span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                {f.numero}
              </span>
            </span>
            <span className="mt-2 text-base font-bold text-slate-800">{f.titulo}</span>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{f.quem}</span>
            <span className="mt-2 text-sm text-slate-600">{f.texto}</span>
          </a>
          {i < FASES.length - 1 && (
            <span
              className="absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 text-lg text-slate-400 lg:block"
              aria-hidden
            >
              →
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

type Papel = { titulo: string; icone: string; ve: string; faz: string[] };

const PAPEIS: Papel[] = [
  {
    titulo: "Administrador",
    icone: "👑",
    ve: "Tudo, de todos os setores.",
    faz: ["Libera o acesso das pessoas", "Cria setores e a árvore de locais", "Vê todos os relatórios"],
  },
  {
    titulo: "Líder",
    icone: "🧭",
    ve: "Só os setores marcados para ele.",
    faz: [
      "Cria e edita os checklists do setor",
      "Cadastra a equipe e os colaboradores do setor",
      "Acompanha no Kanban e em Inspeções",
    ],
  },
  {
    titulo: "Aplicador",
    icone: "✍️",
    ve: "Só os checklists que ele preencheu.",
    faz: ["Preenche os checklists do setor", "Abre chamado para a manutenção no “Não”", "Continua o que deixou pela metade"],
  },
];

/** Os três perfis lado a lado: o que cada um enxerga e faz. */
export function Papeis() {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {PAPEIS.map((p) => (
        <div key={p.titulo} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="flex items-center gap-2 text-base font-bold text-slate-800">
            <span aria-hidden>{p.icone}</span> {p.titulo}
          </p>
          <p className="mt-1 rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-600">
            <b>Vê:</b> {p.ve}
          </p>
          <ul className="mt-2 space-y-1 text-sm text-slate-700">
            {p.faz.map((f) => (
              <li key={f} className="flex gap-2">
                <span className="text-brand-600" aria-hidden>
                  ✓
                </span>
                {f}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Passo({ children, cor = "border-slate-300 bg-white" }: { children: React.ReactNode; cor?: string }) {
  return (
    <span className={`block w-full rounded-xl border px-3 py-2 text-center text-sm font-medium text-slate-800 shadow-sm sm:w-auto ${cor}`}>
      {children}
    </span>
  );
}

function Seta({ rotulo }: { rotulo?: string }) {
  return (
    <span className="flex shrink-0 flex-col items-center text-slate-400 sm:flex-row" aria-hidden>
      {rotulo && <span className="text-[11px] font-semibold text-slate-500 sm:mr-1">{rotulo}</span>}
      <span className="text-lg leading-none sm:hidden">↓</span>
      <span className="hidden text-lg leading-none sm:inline">→</span>
    </span>
  );
}

function Linha({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap">{children}</div>;
}

/** O caminho de um checklist preenchido, do começo ao chamado resolvido. */
export function CaminhoDoChecklist() {
  return (
    <figure aria-label="Caminho de um checklist preenchido" className="space-y-4">
      <div className="rounded-2xl border border-brand-200 bg-brand-50/60 p-4">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">Preenchendo</p>
        <Linha>
          <Passo>Escolher propriedade, setor e checklist</Passo>
          <Seta />
          <Passo>Escolher o local (se pedir) e a data</Passo>
          <Seta />
          <Passo>Responder as seções</Passo>
          <Seta />
          <Passo cor="border-brand-400 bg-brand-600 text-white">Finalizar</Passo>
        </Linha>
        <p className="mt-3 text-xs text-slate-500">
          Cada seção fica salva. Saiu no meio? O checklist fica <b>Em andamento</b> (ou <b>Pausado</b>) e aparece no
          Início em “Em aberto agora” para continuar.
        </p>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">Quando a resposta é “Não”</p>
        <Linha>
          <Passo cor="border-red-200 bg-red-50">Item respondido com “Não”</Passo>
          <Seta />
          <Passo>“Deseja abrir um chamado para manutenção?”</Passo>
          <Seta rotulo="Sim" />
          <Passo>Prioridade, local, o que fazer e fotos</Passo>
          <Seta />
          <Passo cor="border-amber-300 bg-amber-100">🔧 Chamado na Manutenção</Passo>
          <Seta />
          <Passo cor="border-emerald-300 bg-emerald-100">Concluído</Passo>
        </Linha>
        <p className="mt-3 text-xs text-slate-500">
          O chamado vai na hora com <b>Enviar chamado para a manutenção</b> ou, se não enviar, junto quando o checklist é
          finalizado. Respondeu “Não” sem abrir chamado? O item só conta na nota.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">Situação do checklist</p>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-700">Em andamento</span>
          <span className="rounded-full bg-sky-100 px-3 py-1 text-sky-700">Pausada</span>
          <span className="rounded-full bg-brand-100 px-3 py-1 text-brand-700">Finalizada</span>
          <span className="rounded-full bg-slate-200 px-3 py-1 text-slate-600">Cancelada</span>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Finalizado não muda mais. Cancelado fica no histórico, mas não conta nos números.
        </p>
      </div>
    </figure>
  );
}

/** Os dois modelos de checklist, lado a lado. */
export function Modelos() {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-base font-bold text-slate-800">✅ Checklist (avaliação)</p>
        <p className="mt-1 text-sm text-slate-600">
          Confere se está tudo certo. Tem <b>nota</b> (de 0 a 100, pelo peso das perguntas), pode avaliar um colaborador,
          ser ligado a um local e abrir chamado no “Não”.
        </p>
        <p className="mt-2 text-xs text-slate-500">Ex.: Revisão diária dos apartamentos.</p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-base font-bold text-slate-800">📝 Registro</p>
        <p className="mt-1 text-sm text-slate-600">
          Só anota dados, sem nota e sem avaliado. Preencheu, já pode registrar outro em seguida.
        </p>
        <p className="mt-2 text-xs text-slate-500">Ex.: Recreação, registro de atividade.</p>
      </div>
    </div>
  );
}
