"use client";

import { useState, type ReactNode } from "react";
import type { TablesUpdate } from "@/lib/database.types";
import type { PropriedadeRef, SetorChecklist } from "@/lib/checklist-setores";
import { SelectSetor } from "../../../Seletores";
import { TIPOS_ITEM, TIPO_ITEM_LABEL, tipoItem, tipoTemOpcoes, type Pergunta, type TipoItem } from "@/lib/governanca";
import {
  COMPLEMENTOS,
  lerExige,
  respostasPossiveis,
  rotuloResposta,
  type Complemento,
  type Dependencia,
  type Exige,
} from "@/lib/checklist-regras";
import { GRUPOS_PADRAO, grupoDoTipo, tiposDoGrupo, type GrupoItem, type TipoItemPatrimonio } from "@/lib/checklist-patrimonio";
import {
  CAMPOS_PLANO,
  MODOS_CAMPO_PLANO,
  camposDoPlano,
  lerCamposPlano,
  modoCampoPlano,
  mudarCampoPlano,
  type ConfigPlano,
} from "@/lib/checklist-plano";
import { Chave, btnPequeno, btnPequenoPerigo, inputCls } from "../../../ui";
import {
  DESTINOS_CHAMADO,
  ICONE_DESTINO,
  ROTULO_DESTINO,
  ehQuadroChecklist,
  lerDestino,
  paraDestino,
  type DestinoChamado,
} from "@/lib/ambiente-equipe";

/** Alvo de uma condicional: outra pergunta ou uma seção inteira do mesmo checklist. */
export type AlvoCondicional = { tipo: "pergunta" | "secao"; id: string; rotulo: string };

const ICONE: Record<Complemento, string> = { foto: "📷", comentario: "💬" };

/**
 * Uma pergunta no editor do checklist. Fechada mostra o texto e um resumo das
 * regras; aberta, a configuração em blocos: resposta, regras, obrigatórios por
 * resposta, condicionais, organização e item do local.
 */
export function EditorPergunta({
  numero,
  pergunta: original,
  registro = false,
  secoes = [],
  pessoasDe,
  onMoverSecao,
  onSubir,
  onDescer,
  arrastar,
  dependencias,
  alvos,
  tiposItem,
  gruposItem = GRUPOS_PADRAO,
  usaLocal,
  onAtualizar,
  onRemover,
  onRenomearOpcao,
  onRemoverOpcao,
  onAdicionarCondicional,
  onRemoverCondicional,
  destinoDoSetor = null,
}: {
  numero: number;
  /**
   * Checklist da Governança ou da Zeladoria: as duas são a mesma equipe no checklist,
   * então não abre chamado nem para si nem para a outra.
   */
  destinoDoSetor?: DestinoChamado | null;
  pergunta: Pergunta;
  /** Checklist do modelo Registro: esconde o que é de avaliação (peso, N/A, chamado, local). */
  registro?: boolean;
  /** Setores de onde a pergunta "Pessoa da equipe" pode puxar a lista. */
  pessoasDe?: { setores: readonly SetorChecklist[]; propriedades: readonly PropriedadeRef[] };
  /** Seções do checklist, para mudar a pergunta de seção. */
  secoes?: { id: string; nome: string }[];
  onMoverSecao?: (secaoId: string) => void;
  onSubir?: () => void;
  onDescer?: () => void;
  /** Arrastar para mudar a ordem (no computador). */
  arrastar?: {
    destaque: boolean;
    onComecar: () => void;
    onPassar: () => void;
    onSoltar: () => void;
    onTerminar: () => void;
  };
  /** Condicionais em que esta pergunta é a que dispara. */
  dependencias: Dependencia[];
  /** Outras perguntas e seções do checklist que podem ser mostradas. */
  alvos: AlvoCondicional[];
  tiposItem: TipoItemPatrimonio[];
  gruposItem?: GrupoItem[];
  /** O checklist pede o local (UH/área): dá para ligar a pergunta a um item dele. */
  usaLocal: boolean;
  /** Grava; devolve se deu certo (para desfazer a mudança da tela se falhar). */
  onAtualizar: (patch: TablesUpdate<"gov_perguntas">) => Promise<boolean> | void;
  onRemover: () => void;
  onRenomearOpcao: (antiga: string, nova: string) => void;
  onRemoverOpcao: (opcao: string) => void;
  onAdicionarCondicional: (gatilho: string, alvo: AlvoCondicional) => void;
  onRemoverCondicional: (dependencia: Dependencia) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [pegando, setPegando] = useState(false);
  // Mostra a mudança na hora; quando a página recarrega com o dado salvo, vale o do banco.
  const [otimista, setOtimista] = useState<{ base: Pergunta; patch: TablesUpdate<"gov_perguntas"> } | null>(null);
  const p = (otimista && otimista.base === original ? { ...original, ...otimista.patch } : original) as Pergunta;
  function atualizar(patch: TablesUpdate<"gov_perguntas">) {
    setOtimista((atual) => ({ base: original, patch: { ...(atual && atual.base === original ? atual.patch : {}), ...patch } }));
    void Promise.resolve(onAtualizar(patch)).then((ok) => {
      if (ok === false) setOtimista(null);
    });
  }
  const tipo = tipoItem(p.tipo);
  const exige = lerExige(p.exige);
  const tipoDoItem = tiposItem.find((t) => t.id === p.tipo_item_id);
  const destino: DestinoChamado = lerDestino(p.chamado_destino) ?? "manutencao";

  const resumo = [
    p.obrigatoria ? "Obrigatória" : "Opcional",
    p.permite_na && "Aceita N/A",
    p.permite_comentario !== false && "Aceita comentário",
    p.permite_foto !== false && "Aceita anexo",
    tipo === "selecao_unica" && p.aceita_nova_opcao && "Aceita opção nova",
    tipo === "sim_nao" && p.plano_acao && `${ICONE_DESTINO[destino]} Plano de ação ${paraDestino(destino)} no “Não”`,
    tipo === "sim_nao" &&
      p.plano_acao &&
      camposDoPlano(lerCamposPlano(p.plano_campos)).length > 0 &&
      `Chamado pede ${camposDoPlano(lerCamposPlano(p.plano_campos))
        .map((c) => c.rotulo.toLowerCase())
        .join(", ")}`,
    tipo === "sim_nao" && Number(p.peso) !== 1 && `Peso ${p.peso}`,
    Object.keys(exige).length > 0 && "Exige foto/comentário",
    dependencias.length > 0 && `${dependencias.length} ${dependencias.length === 1 ? "condicional" : "condicionais"}`,
    tipoDoItem && `Confere ${tipoDoItem.nome}`,
    p.grupo && `Subárea: ${p.grupo}`,
  ].filter(Boolean) as string[];

  return (
    <li
      className={`py-3 ${arrastar?.destaque ? "rounded-lg bg-brand-50 outline-dashed outline-2 outline-brand-300" : ""}`}
      draggable={pegando}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        arrastar?.onComecar();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        arrastar?.onPassar();
      }}
      onDrop={(e) => {
        e.preventDefault();
        arrastar?.onSoltar();
      }}
      onDragEnd={() => {
        setPegando(false);
        arrastar?.onTerminar();
      }}
    >
      <div className="flex items-start gap-1.5 sm:gap-2">
        <div className="flex shrink-0 flex-col items-center">
          {arrastar && (
            <span
              className="hidden cursor-grab select-none px-1 text-lg leading-none text-slate-300 hover:text-slate-500 active:cursor-grabbing sm:block"
              title="Arraste para mudar a ordem"
              aria-hidden
              onMouseDown={() => setPegando(true)}
              onMouseUp={() => setPegando(false)}
            >
              ⠿
            </span>
          )}
          <span className="w-6 text-center text-xs text-slate-400">{numero}.</span>
          <span className="mt-0.5 flex flex-col">
            <button type="button" onClick={onSubir} disabled={!onSubir} className="px-1.5 py-0.5 text-sm leading-none text-slate-400 hover:text-brand-700 disabled:invisible" aria-label="Subir pergunta" title="Subir">
              ▲
            </button>
            <button type="button" onClick={onDescer} disabled={!onDescer} className="px-1.5 py-0.5 text-sm leading-none text-slate-400 hover:text-brand-700 disabled:invisible" aria-label="Descer pergunta" title="Descer">
              ▼
            </button>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <input
            key={`${p.id}-${p.texto}`}
            defaultValue={p.texto}
            onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== p.texto && atualizar({ texto: e.target.value.trim() })}
            aria-label={`Pergunta ${numero}`}
            className={inputCls}
          />
          {!aberto && (
            <p className="mt-1 flex flex-wrap gap-1">
              {resumo.map((r) => (
                <span key={r} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                  {r}
                </span>
              ))}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          className={`${btnPequeno} mt-1 shrink-0`}
          aria-expanded={aberto}
        >
          {TIPO_ITEM_LABEL[tipo].split(" (")[0]} {aberto ? "▴" : "▾"}
        </button>
      </div>

      {aberto && (
        <div className="mt-3 space-y-5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:ml-8">
          <Bloco titulo="Resposta" ajuda="Como a pergunta é respondida.">
            <select
              className={`${inputCls} sm:max-w-xs`}
              value={tipo}
              onChange={(e) => atualizar({ tipo: e.target.value as TipoItem })}
              aria-label="Tipo de resposta"
            >
              {TIPOS_ITEM.map((t) => (
                <option key={t} value={t}>
                  {TIPO_ITEM_LABEL[t]}
                </option>
              ))}
            </select>
            {tipo === "pessoa" && (
              <div className="mt-3 space-y-1">
                <label className="block sm:max-w-sm">
                  <span className="mb-1 block text-xs font-medium text-slate-500">Puxar pessoas de</span>
                  <SelectSetor
                    value={p.pessoas_setor_id ?? ""}
                    onChange={(id) => atualizar({ pessoas_setor_id: id || null })}
                    setores={pessoasDe?.setores.filter((s) => s.ativo || s.id === p.pessoas_setor_id) ?? []}
                    propriedades={pessoasDe?.propriedades ?? []}
                    vazio="Setor deste checklist"
                  />
                </label>
                <p className="text-xs text-slate-500">
                  Aparecem os colaboradores desse setor (Cadastros › Colaboradores). Quem preenche escolhe da lista; não precisa
                  ser a mesma pessoa.
                </p>
              </div>
            )}
            {tipoTemOpcoes(tipo) && (
              <ListaOpcoes
                opcoes={p.opcoes}
                onMudarOrdem={(opcoes) => atualizar({ opcoes })}
                onAdicionar={(opcao) => atualizar({ opcoes: [...p.opcoes, opcao] })}
                onRenomear={onRenomearOpcao}
                onRemover={onRemoverOpcao}
              />
            )}
            {tipo === "selecao_unica" && (
              <div className="mt-3">
                <Chave
                  ligado={Boolean(p.aceita_nova_opcao)}
                  onChange={(v) => atualizar({ aceita_nova_opcao: v })}
                  ajuda="Quem preenche digita e a lista vai filtrando. Se não achar, escreve a opção e ela entra na lista para as próximas vezes."
                >
                  Pode digitar uma opção nova
                </Chave>
              </div>
            )}
          </Bloco>

          <Bloco titulo="Regras">
            <div className="grid gap-3 sm:grid-cols-2">
              <Chave ligado={p.obrigatoria} onChange={(v) => atualizar({ obrigatoria: v })} ajuda="Precisa responder para seguir.">
                Obrigatória
              </Chave>
              {!registro && (
                <Chave ligado={p.permite_na} onChange={(v) => atualizar({ permite_na: v })} ajuda="Mostra o botão “Não se aplica”.">
                  Aceita N/A
                </Chave>
              )}
              <Chave
                ligado={p.permite_comentario !== false}
                onChange={(v) => atualizar({ permite_comentario: v })}
                ajuda="Mostra o botão Comentar. Se uma resposta exige comentário, aparece mesmo assim."
              >
                Aceita comentário
              </Chave>
              <Chave
                ligado={p.permite_foto !== false}
                onChange={(v) => atualizar({ permite_foto: v })}
                ajuda="Mostra o botão Anexar (foto, vídeo ou documento). Se uma resposta exige anexo, aparece mesmo assim."
              >
                Aceita anexo
              </Chave>
              {tipo === "sim_nao" && !registro && (
                <Chave
                  ligado={p.plano_acao}
                  onChange={(v) => atualizar({ plano_acao: v })}
                  ajuda="Ao responder Não, quem aplica preenche um chamado e pode enviar na hora; se não enviar, ele vai ao concluir o checklist."
                >
                  “Não” tem plano de ação (chamado)
                </Chave>
              )}
              {tipo === "sim_nao" && !registro && (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    key={`${p.id}-peso-${p.peso}`}
                    type="number"
                    min={0}
                    step={0.5}
                    defaultValue={p.peso}
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                    onBlur={(e) => {
                      const peso = Number(e.target.value);
                      if (Number.isFinite(peso) && peso >= 0 && peso !== Number(p.peso)) atualizar({ peso });
                    }}
                  />
                  <span>
                    <span className="block font-medium text-slate-700">Peso na nota</span>
                    <span className="block text-xs text-slate-500">1 é o normal; 0 não conta na nota.</span>
                  </span>
                </label>
              )}
            </div>
          </Bloco>

          {tipo === "sim_nao" && p.plano_acao && !registro && (
            <Bloco
              titulo="Plano de ação"
              ajuda="Para onde vai o chamado e o que pedir. Prioridade, o que fazer e o local sempre aparecem."
            >
              <fieldset className="mb-4">
                <legend className="mb-1.5 block text-xs font-medium text-slate-500">Para onde vai o chamado</legend>
                {destinoDoSetor && ehQuadroChecklist(destino) && (
                  <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    Este checklist é da {ROTULO_DESTINO[destinoDoSetor]}: não abre chamado para a Governança nem para a
                    Zeladoria (são a mesma equipe no checklist). Escolha Manutenção ou TI, ou desligue o plano de ação.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {DESTINOS_CHAMADO.filter((d) => !destinoDoSetor || !ehQuadroChecklist(d) || d === destino).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => d !== destino && atualizar({ chamado_destino: d })}
                      aria-pressed={d === destino}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                        d === destino
                          ? "border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-500"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      <span aria-hidden>{ICONE_DESTINO[d]}</span> {ROTULO_DESTINO[d]}
                    </button>
                  ))}
                </div>
              </fieldset>
              <CamposDoPlano config={lerCamposPlano(p.plano_campos)} onSalvar={(c) => atualizar({ plano_campos: c })} />
            </Bloco>
          )}

          {!registro && respostasPossiveis(tipo, p.opcoes).length > 0 && (
            <Bloco titulo="Obrigatório conforme a resposta" ajuda="Ex.: se a resposta for Não, exigir foto.">
              <ExigenciasPorResposta respostas={respostasPossiveis(tipo, p.opcoes)} exige={exige} onSalvar={(e) => atualizar({ exige: e })} />
            </Bloco>
          )}

          {respostasPossiveis(tipo, p.opcoes).length > 0 && (
            <Bloco
              titulo="Condicionais"
              ajuda="Uma resposta mostra outra pergunta ou uma seção inteira. Sem essa resposta, o alvo fica escondido e não conta."
            >
              <Condicionais
                respostas={respostasPossiveis(tipo, p.opcoes)}
                dependencias={dependencias}
                alvos={alvos}
                onAdicionar={onAdicionarCondicional}
                onRemover={onRemoverCondicional}
              />
            </Bloco>
          )}

          {usaLocal && !registro && (
            <Bloco
              titulo="Conferir item do local"
              ajuda="Na hora de responder aparece o que está cadastrado na UH (ex.: TV SAMSUNG 50'), e quem aplica avisa se encontrou outro modelo."
            >
              <select
                className={`${inputCls} sm:max-w-xs`}
                value={p.tipo_item_id ?? ""}
                onChange={(e) => atualizar({ tipo_item_id: e.target.value || null })}
                aria-label="Item do local"
              >
                <option value="">Não confere item</option>
                {gruposItem.map((g) => (
                  <optgroup key={g.codigo} label={g.nome}>
                    {tiposDoGrupo(tiposItem, g.codigo, p.tipo_item_id ?? undefined, gruposItem)
                      .filter((t) => grupoDoTipo(t, gruposItem) === g.codigo)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </Bloco>
          )}

          <Bloco titulo="Organização">
            <div className="grid gap-3 sm:grid-cols-2">
              {secoes.length > 1 && onMoverSecao && (
                <Campo rotulo="Seção" ajuda="Em qual seção a pergunta fica.">
                  <select className={inputCls} value={p.secao_id} onChange={(e) => onMoverSecao(e.target.value)}>
                    {secoes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                </Campo>
              )}
              {!registro && (
              <Campo rotulo="Subárea" ajuda="Agrupa perguntas dentro da seção (ex.: Banheiro).">
                <input
                  key={`${p.id}-g-${p.grupo ?? ""}`}
                  className={inputCls}
                  defaultValue={p.grupo ?? ""}
                  placeholder="Ex.: Bombas › Bomba 1"
                  onBlur={(e) => (e.target.value.trim() || null) !== p.grupo && atualizar({ grupo: e.target.value.trim() || null })}
                />
              </Campo>
              )}
              <Campo rotulo="Dica" ajuda="Texto de ajuda que aparece embaixo da pergunta.">
                <input
                  key={`${p.id}-d-${p.dica ?? ""}`}
                  className={inputCls}
                  defaultValue={p.dica ?? ""}
                  onBlur={(e) => (e.target.value.trim() || null) !== p.dica && atualizar({ dica: e.target.value.trim() || null })}
                />
              </Campo>
            </div>
          </Bloco>

          <div className="flex justify-end border-t border-slate-200 pt-3">
            <button type="button" onClick={onRemover} className={btnPequenoPerigo}>
              Excluir pergunta
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Cada campo extra do plano: não pede, opcional ou obrigatório. */
function CamposDoPlano({ config, onSalvar }: { config: ConfigPlano; onSalvar: (config: ConfigPlano) => void }) {
  return (
    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
      {CAMPOS_PLANO.map((c) => {
        const atual = modoCampoPlano(config, c.campo);
        return (
          <div key={c.campo} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="min-w-0 text-sm">
              <b className="font-medium text-slate-700">{c.rotulo}</b>
              <span className="ml-1 text-xs text-slate-400">{c.dica}</span>
            </span>
            <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-slate-300 text-xs font-semibold">
              {MODOS_CAMPO_PLANO.map((m) => (
                <button
                  key={m.valor}
                  type="button"
                  aria-pressed={atual === m.valor}
                  onClick={() => atual !== m.valor && onSalvar(mudarCampoPlano(config, c.campo, m.valor))}
                  className={`px-2.5 py-1.5 ${
                    atual === m.valor
                      ? m.valor === "obrigatorio"
                        ? "bg-red-600 text-white"
                        : m.valor === "opcional"
                          ? "bg-brand-600 text-white"
                          : "bg-slate-600 text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {m.rotulo}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Bloco({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">{titulo}</h4>
        {ajuda && <p className="text-xs text-slate-500">{ajuda}</p>}
      </div>
      {children}
    </section>
  );
}

function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{rotulo}</span>
      {children}
      {ajuda && <span className="mt-1 block text-xs text-slate-500">{ajuda}</span>}
    </label>
  );
}

/** Opções da lista, uma por linha: renomear, mudar a ordem, remover e adicionar. */
function ListaOpcoes({
  opcoes,
  onMudarOrdem,
  onAdicionar,
  onRenomear,
  onRemover,
}: {
  opcoes: string[];
  onMudarOrdem: (opcoes: string[]) => void;
  onAdicionar: (opcao: string) => void;
  onRenomear: (antiga: string, nova: string) => void;
  onRemover: (opcao: string) => void;
}) {
  const [nova, setNova] = useState("");

  function mover(i: number, delta: -1 | 1) {
    const lista = [...opcoes];
    [lista[i], lista[i + delta]] = [lista[i + delta], lista[i]];
    onMudarOrdem(lista);
  }

  function adicionar(e: React.FormEvent) {
    e.preventDefault();
    const texto = nova.trim();
    if (!texto || opcoes.includes(texto)) return;
    onAdicionar(texto);
    setNova("");
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-700">Opções da lista</p>
      <ul className="space-y-1.5">
        {opcoes.map((o, i) => (
          <li key={`${i}-${o}`} className="flex items-center gap-1.5">
            <input
              defaultValue={o}
              className={inputCls}
              aria-label={`Opção ${i + 1}`}
              onBlur={(e) => {
                const texto = e.target.value.trim();
                if (texto && texto !== o && !opcoes.includes(texto)) onRenomear(o, texto);
                else e.target.value = o;
              }}
            />
            <button type="button" className={btnPequeno} onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir opção">
              ↑
            </button>
            <button
              type="button"
              className={btnPequeno}
              onClick={() => mover(i, 1)}
              disabled={i === opcoes.length - 1}
              aria-label="Descer opção"
            >
              ↓
            </button>
            <button type="button" className={btnPequenoPerigo} onClick={() => onRemover(o)} aria-label={`Remover ${o}`}>
              ✕
            </button>
          </li>
        ))}
        {opcoes.length === 0 && <li className="text-sm text-slate-500">Nenhuma opção ainda.</li>}
      </ul>
      <form onSubmit={adicionar} className="flex gap-2">
        <input className={inputCls} value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nova opção (ex.: Outro)" />
        <button type="submit" className={btnPequeno} disabled={!nova.trim()}>
          + Adicionar
        </button>
      </form>
    </div>
  );
}

/** Por resposta, o que vira obrigatório: foto e/ou comentário. */
function ExigenciasPorResposta({
  respostas,
  exige,
  onSalvar,
}: {
  respostas: string[];
  exige: Exige;
  onSalvar: (exige: Exige) => void;
}) {
  function alternar(resposta: string, c: Complemento) {
    const lista = exige[resposta] ?? [];
    const proxima = lista.includes(c) ? lista.filter((x) => x !== c) : [...lista, c];
    const resto: Exige = Object.fromEntries(Object.entries(exige).filter(([chave]) => chave !== resposta));
    onSalvar(proxima.length ? { ...resto, [resposta]: proxima } : resto);
  }

  return (
    <ul className="space-y-1.5">
      {respostas.map((r) => (
        <li
          key={r}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
        >
          <span className="text-sm text-slate-700">
            Se for <b>{rotuloResposta(r)}</b>, exigir:
          </span>
          <span className="flex gap-1.5">
            {COMPLEMENTOS.map((c) => {
              const marcado = (exige[r] ?? []).includes(c.valor);
              return (
                <button
                  key={c.valor}
                  type="button"
                  aria-pressed={marcado}
                  onClick={() => alternar(r, c.valor)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    marcado
                      ? "border-brand-500 bg-brand-600 text-white"
                      : "border-slate-300 bg-white text-slate-600 hover:border-brand-300"
                  }`}
                >
                  {ICONE[c.valor]} {c.rotulo}
                </button>
              );
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Condicionais da pergunta: "se responder X, mostrar Y". */
function Condicionais({
  respostas,
  dependencias,
  alvos,
  onAdicionar,
  onRemover,
}: {
  respostas: string[];
  dependencias: Dependencia[];
  alvos: AlvoCondicional[];
  onAdicionar: (gatilho: string, alvo: AlvoCondicional) => void;
  onRemover: (dependencia: Dependencia) => void;
}) {
  const [gatilho, setGatilho] = useState("");
  const [alvoChave, setAlvoChave] = useState("");
  const chave = (a: { tipo: string; id: string }) => `${a.tipo}:${a.id}`;
  const nomeDoAlvo = (d: Dependencia) =>
    alvos.find((a) => a.id === (d.filho_pergunta_id ?? d.filho_secao_id))?.rotulo ?? "(removido)";

  return (
    <div className="space-y-2">
      {dependencias.length > 0 && (
        <ul className="space-y-1.5">
          {dependencias.map((d) => (
            <li
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <span className="min-w-0">
                Se for <b>{rotuloResposta(d.gatilho)}</b> → mostra {d.filho_secao_id ? "a seção " : ""}
                <b>{nomeDoAlvo(d)}</b>
              </span>
              <button type="button" className={btnPequenoPerigo} onClick={() => onRemover(d)}>
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 sm:grid-cols-[11rem_1fr_auto]">
        <select className={inputCls} value={gatilho} onChange={(e) => setGatilho(e.target.value)} aria-label="Se a resposta for">
          <option value="">Se a resposta for…</option>
          {respostas.map((r) => (
            <option key={r} value={r}>
              {rotuloResposta(r)}
            </option>
          ))}
        </select>
        <select className={inputCls} value={alvoChave} onChange={(e) => setAlvoChave(e.target.value)} aria-label="Mostrar">
          <option value="">…mostrar</option>
          {alvos.map((a) => (
            <option key={chave(a)} value={chave(a)}>
              {a.tipo === "secao" ? "Seção: " : "Pergunta: "}
              {a.rotulo}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btnPequeno}
          disabled={!gatilho || !alvoChave}
          onClick={() => {
            const alvo = alvos.find((a) => chave(a) === alvoChave);
            if (!alvo) return;
            onAdicionar(gatilho, alvo);
            setGatilho("");
            setAlvoChave("");
          }}
        >
          + Adicionar
        </button>
      </div>
    </div>
  );
}
