"use client";

import { useId, useState } from "react";
import {
  CARINHAS,
  tipoItem,
  usaListaSuspensa,
  type Pergunta,
  type Prioridade,
  type RespostaValor,
} from "@/lib/governanca";
import { complementosExigidos, complementosFaltando } from "@/lib/checklist-regras";
import { camposDoPlano, lerCamposPlano, planoFaltando, type ExtrasPlano } from "@/lib/checklist-plano";
import { ACEITA_ANEXO, MAX_ANEXO_BYTES, nomeDoAnexo, tipoAnexo } from "@/lib/checklist-anexo";
import { inputCls, labelCls } from "../ui";
import { Inicial } from "./PassoDados";
import { filtrarOpcoes, limparOpcao, opcaoExistente } from "@/lib/checklist-opcoes";
import { MAX_FOTOS_CHAMADO } from "@/lib/checklist-chamado";
import { ICONE_DESTINO, ROTULO_DESTINO, lerDestino, paraDestino, type DestinoChamado } from "@/lib/ambiente-equipe";

/** Exemplo do "O que precisa ser feito?" conforme a área que recebe. */
const EXEMPLO_PEDIDO: Record<DestinoChamado, string> = {
  manutencao: "Ex.: Pintar a parede, esconder os cabos da TV",
  ti: "Ex.: TV sem sinal, Wi-Fi não conecta",
  governanca: "Ex.: Trocar o edredom, repor amenities",
  zeladoria: "Ex.: Limpar o corredor, recolher o lixo",
};

export type PlanoLocal = {
  prioridade: Prioridade;
  o_que_fazer: string;
  quem_vai_fazer: string;
  quem_pediu: string;
  /** Detalhes opcionais do chamado (vão em "Observação"). */
  detalhes: string;
  /** Prazo, onde (o local do chamado), por quê, como e custo. */
  extras: ExtrasPlano;
  /** Fotos do problema que vão no chamado (arquivo novo ou já salvo no Storage). */
  fotos: FotoChamado[];
  /** Chamado já aberto (ao concluir o checklist; antes havia o botão Enviar). */
  demandaId: string | null;
  token: string | null;
};

export type FotoChamado = { arquivo: File | null; url: string };

export type RespostaLocal = {
  resposta: RespostaValor | "na" | null;
  valor: string;
  selecionadas: string[];
  comentario: string;
  mostrarComentario: boolean;
  anexoFile: File | null;
  anexoPreview: string | null;
  /** O item encontrado no local é diferente do cadastrado (e qual é). */
  itemDiferente: boolean;
  itemEncontrado: string;
  plano: PlanoLocal | null;
};

export function respostaVazia(): RespostaLocal {
  return {
    resposta: null,
    valor: "",
    selecionadas: [],
    comentario: "",
    mostrarComentario: false,
    anexoFile: null,
    anexoPreview: null,
    itemDiferente: false,
    itemEncontrado: "",
    plano: null,
  };
}

/** Item do local que a pergunta confere: o tipo (ex.: TV) e o que está cadastrado. */
export type ConferenciaItem = { tipo: string; previsto: string | null };

/**
 * Chamado do plano de ação (para Manutenção, TI, Governança ou Zeladoria, conforme a
 * pergunta), como na tela Abrir chamado: o local já vem da UH
 * (dá para detalhar) e quem pede é sempre quem está aplicando.
 */
function planoVazio(quemPediu: string, local: string): PlanoLocal {
  return {
    prioridade: "media",
    o_que_fazer: "",
    quem_vai_fazer: "",
    quem_pediu: quemPediu,
    detalhes: "",
    extras: { onde: local },
    fotos: [],
    demandaId: null,
    token: null,
  };
}

const botao =
  "inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition";
const botaoSolto = "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50";

export function PerguntaItem({
  pergunta,
  valor,
  onChange,
  quemPediu,
  local,
  conferencia,
  pessoas = [],
  onEnviarChamado,
}: {
  pergunta: Pergunta;
  valor: RespostaLocal;
  onChange: (v: RespostaLocal) => void;
  /** Pergunta ligada a um item do local: mostra o cadastrado e pede aviso se for diferente. */
  conferencia?: ConferenciaItem | null;
  /** Quem está aplicando: vai como solicitante do chamado. */
  quemPediu: string;
  /** Onde o chamado vai ser aberto (ex.: "UH 1002"). */
  local?: string | null;
  /** Pergunta "Pessoa da equipe": os nomes que dá para escolher. */
  pessoas?: string[];
  /** Botão "Enviar chamado agora": salva e abre o chamado na hora. Devolve o erro, se houver. */
  onEnviarChamado?: () => Promise<string | null>;
}) {
  const [anexoErro, setAnexoErro] = useState<string | null>(null);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  // Chamado já aberto: o item fica como Não e o chamado não se edita mais aqui.
  const chamadoEnviado = Boolean(valor.plano?.demandaId);
  const tipo = tipoItem(pergunta.tipo);
  // Para onde vai o chamado do plano de ação (configurado na pergunta).
  const destino = lerDestino(pergunta.chamado_destino) ?? "manutencao";
  const na = valor.resposta === "na";
  // Lista aberta: busca enquanto digita e aceita opção nova.
  const listaAberta = tipo === "selecao_unica" && Boolean(pergunta.aceita_nova_opcao);
  // O que a resposta escolhida exige (configurado no checklist) e o que ainda falta.
  const exigidos = complementosExigidos({ tipo, exige: pergunta.exige }, valor);
  const faltando = complementosFaltando({ tipo, exige: pergunta.exige }, valor);
  const comentarioObrigatorio = exigidos.includes("comentario");
  const configPlano = lerCamposPlano(pergunta.plano_campos);
  // "Onde" já é o campo Local do chamado, sempre visível.
  const camposPlano = camposDoPlano(configPlano).filter((c) => c.campo !== "onde");
  const faltandoPlano = valor.plano ? planoFaltando(configPlano, valor.plano.extras) : [];
  // Item que não aceita comentário/foto esconde o botão, a não ser que a resposta exija.
  const aceitaComentario = pergunta.permite_comentario !== false || comentarioObrigatorio || Boolean(valor.comentario);
  const aceitaFoto = pergunta.permite_foto !== false || exigidos.includes("foto") || Boolean(valor.anexoPreview);
  // Arquivo novo: pelo próprio arquivo. Já salvo: pela extensão da URL.
  const origemAnexo = valor.anexoFile?.name ?? valor.anexoPreview ?? "";
  const tipoDoAnexo = valor.anexoPreview ? tipoAnexo(origemAnexo, valor.anexoFile?.type) : null;
  const nomeAnexo = nomeDoAnexo(origemAnexo);

  function setSimNao(r: RespostaValor) {
    if (chamadoEnviado && r !== "nao") return;
    onChange({ ...valor, resposta: r, plano: r === "nao" ? valor.plano : null });
  }

  // No "Não", quem aplica decide se abre o chamado do plano de ação (vai ao concluir o checklist).
  function abrirChamado(abrir: boolean) {
    onChange({ ...valor, plano: abrir ? (valor.plano ?? planoVazio(quemPediu, local ?? "")) : null });
  }

  function alternarNa() {
    if (chamadoEnviado) return;
    onChange(
      na
        ? { ...valor, resposta: null }
        : { ...valor, resposta: "na", valor: "", selecionadas: [], plano: null },
    );
  }

  function setValor(v: string) {
    onChange({ ...valor, valor: v, resposta: null });
  }

  function alternarOpcao(op: string) {
    const tem = valor.selecionadas.includes(op);
    onChange({
      ...valor,
      resposta: null,
      selecionadas: tem ? valor.selecionadas.filter((o) => o !== op) : [...valor.selecionadas, op],
    });
  }

  function setPlano(patch: Partial<PlanoLocal>) {
    onChange({
      ...valor,
      plano: { ...(valor.plano ?? planoVazio(quemPediu, local ?? "")), ...patch },
    });
  }

  function adicionarFotos(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    e.target.value = "";
    const atuais = valor.plano?.fotos ?? [];
    const fotos = arquivos.filter((a) => tipoAnexo(a.name, a.type) === "foto" && a.size <= MAX_ANEXO_BYTES);
    setErroFoto(fotos.length < arquivos.length ? "Só fotos, de até 50 MB." : null);
    const novas = fotos
      .slice(0, Math.max(0, MAX_FOTOS_CHAMADO - atuais.length))
      .map((a) => ({ arquivo: a, url: URL.createObjectURL(a) }));
    if (novas.length) setPlano({ fotos: [...atuais, ...novas] });
  }

  function removerFoto(i: number) {
    const atuais = valor.plano?.fotos ?? [];
    const foto = atuais[i];
    if (foto?.arquivo) URL.revokeObjectURL(foto.url);
    setPlano({ fotos: atuais.filter((_, j) => j !== i) });
  }

  async function enviarChamado() {
    if (!onEnviarChamado || enviando) return;
    setEnviando(true);
    setErroEnvio(null);
    const erro = await onEnviarChamado();
    setEnviando(false);
    setErroEnvio(erro);
  }

  function handleAnexo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;

    if (!tipoAnexo(file.name, file.type)) {
      return setAnexoErro("Envie foto, vídeo ou documento (PDF, Word, Excel...).");
    }
    if (file.size > MAX_ANEXO_BYTES) return setAnexoErro("O arquivo deve ter no máximo 50 MB.");

    setAnexoErro(null);
    if (valor.anexoPreview) URL.revokeObjectURL(valor.anexoPreview);
    onChange({ ...valor, anexoFile: file, anexoPreview: URL.createObjectURL(file) });
  }

  function removerAnexo() {
    if (valor.anexoPreview) URL.revokeObjectURL(valor.anexoPreview);
    setAnexoErro(null);
    onChange({ ...valor, anexoFile: null, anexoPreview: null });
  }

  const borda =
    tipo === "sim_nao" && valor.resposta === "sim"
      ? "border-brand-300"
      : tipo === "sim_nao" && valor.resposta === "nao"
        ? "border-red-300"
        : "border-slate-200";

  return (
    <div className={`rounded-2xl border bg-white p-5 shadow-sm ${borda}`}>
      <p className="font-medium text-slate-800">
        {pergunta.texto}
        {!pergunta.obrigatoria && <span className="ml-1 text-xs font-normal text-slate-400">(opcional)</span>}
      </p>
      {pergunta.dica && <p className="mt-0.5 text-xs text-slate-500">{pergunta.dica}</p>}

      {conferencia && (
        <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-sm">
          <p className="text-sky-900">
            {conferencia.previsto ? (
              <>
                No cadastro desta UH: <b>{conferencia.tipo} {conferencia.previsto}</b>
              </>
            ) : (
              <>Nenhum item “{conferencia.tipo}” cadastrado neste local.</>
            )}
          </p>
          <label className="mt-1.5 flex items-center gap-2 text-sky-900">
            <input
              type="checkbox"
              checked={valor.itemDiferente}
              onChange={(e) => onChange({ ...valor, itemDiferente: e.target.checked })}
            />
            {conferencia.previsto ? "O que tem aqui é diferente do cadastro" : "Encontrei esse item aqui"}
          </label>
          {valor.itemDiferente && (
            <input
              className={`${inputCls} mt-2`}
              value={valor.itemEncontrado}
              onChange={(e) => onChange({ ...valor, itemEncontrado: e.target.value })}
              placeholder="O que você encontrou? (marca e modelo) — obrigatório"
            />
          )}
        </div>
      )}

      <div className="mt-3">
        {tipo === "sim_nao" && (
          // Não à esquerda e Sim à direita, como no Checklist Fácil.
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSimNao("nao")}
              className={`${botao} ${valor.resposta === "nao" ? "bg-red-600 text-white" : botaoSolto}`}
            >
              ✕ Não
            </button>
            <button
              type="button"
              onClick={() => setSimNao("sim")}
              disabled={chamadoEnviado}
              title={chamadoEnviado ? "O chamado já foi aberto para este item" : undefined}
              className={`${botao} ${valor.resposta === "sim" ? "bg-brand-600 text-white" : botaoSolto}`}
            >
              ✓ Sim
            </button>
          </div>
        )}

        {tipo === "carinhas" && (
          <div className="grid grid-cols-3 gap-2">
            {CARINHAS.map((c) => (
              <button
                key={c.valor}
                type="button"
                disabled={na}
                onClick={() => setValor(c.valor)}
                className={`${botao} flex-col gap-0.5 ${valor.valor === c.valor ? "bg-brand-600 text-white" : botaoSolto}`}
              >
                <span className="text-2xl">{c.emoji}</span>
                <span className="text-xs">{c.rotulo}</span>
              </button>
            ))}
          </div>
        )}

        {tipo === "texto_curto" && (
          <input className={inputCls} disabled={na} value={valor.valor} onChange={(e) => setValor(e.target.value)} />
        )}

        {tipo === "texto_longo" && (
          <textarea
            className={inputCls}
            rows={3}
            disabled={na}
            value={valor.valor}
            onChange={(e) => setValor(e.target.value)}
          />
        )}

        {(tipo === "numero" || tipo === "decimal" || tipo === "porcentagem") && (
          <div className="flex items-center gap-2">
            <input
              className={`${inputCls} max-w-48`}
              type="number"
              inputMode={tipo === "numero" ? "numeric" : "decimal"}
              step={tipo === "numero" ? 1 : "any"}
              disabled={na}
              value={valor.valor}
              onChange={(e) => setValor(e.target.value)}
            />
            {tipo === "porcentagem" && <span className="text-sm text-slate-500">%</span>}
          </div>
        )}

        {(tipo === "data" || tipo === "mes_ano" || tipo === "hora") && (
          <input
            className={`${inputCls} max-w-56`}
            type={tipo === "data" ? "date" : tipo === "mes_ano" ? "month" : "time"}
            disabled={na}
            value={valor.valor}
            onChange={(e) => setValor(e.target.value)}
          />
        )}

        {tipo === "pessoa" && <EscolhaPessoa pessoas={pessoas} valor={valor.valor} bloqueado={na} onEscolher={setValor} />}

        {listaAberta && <ListaComBusca opcoes={pergunta.opcoes} valor={valor.valor} bloqueado={na} onEscolher={setValor} />}

        {usaListaSuspensa(tipo, pergunta.opcoes) && !listaAberta && (
          <select
            className={inputCls}
            disabled={na}
            value={valor.valor}
            onChange={(e) => setValor(e.target.value)}
          >
            <option value="">Selecione…</option>
            {pergunta.opcoes.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
        )}

        {tipo === "selecao_unica" && !usaListaSuspensa(tipo, pergunta.opcoes) && !listaAberta && (
          <div className="space-y-1.5">
            {pergunta.opcoes.map((op) => (
              <label
                key={op}
                className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                  valor.valor === op ? "border-brand-400 bg-brand-50" : "border-slate-200"
                } ${na ? "opacity-50" : ""}`}
              >
                <input
                  type="radio"
                  className="mt-0.5"
                  disabled={na}
                  checked={valor.valor === op}
                  onChange={() => setValor(op)}
                />
                <span>{op}</span>
              </label>
            ))}
          </div>
        )}

        {tipo === "selecao_multipla" && (
          <div className="space-y-1.5">
            {pergunta.opcoes.map((op) => {
              const marcada = valor.selecionadas.includes(op);
              return (
                <label
                  key={op}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                    marcada ? "border-brand-400 bg-brand-50" : "border-slate-200"
                  } ${na ? "opacity-50" : ""}`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    disabled={na}
                    checked={marcada}
                    onChange={() => alternarOpcao(op)}
                  />
                  <span>{op}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {pergunta.permite_na && (
          <button
            type="button"
            onClick={alternarNa}
            disabled={chamadoEnviado}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              na ? "border-slate-500 bg-slate-500 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            N/A
          </button>
        )}
        {aceitaComentario && (
          <button
            type="button"
            onClick={() => onChange({ ...valor, mostrarComentario: !valor.mostrarComentario })}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            💬 {valor.mostrarComentario || valor.comentario ? "Comentário" : "Comentar"}
          </button>
        )}
        {aceitaFoto && (
          <label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
            📎 {valor.anexoPreview ? "Trocar anexo" : "Anexar"}
            {/* Sem "capture": no celular deixa escolher câmera, galeria ou arquivos. */}
            <input type="file" accept={ACEITA_ANEXO} className="hidden" onChange={handleAnexo} />
          </label>
        )}
      </div>
      {anexoErro &&<p className="mt-1 text-xs text-red-600">{anexoErro}</p>}
      {faltando.length > 0 && (
        <p className="mt-2 text-xs font-medium text-red-600">
          Para esta resposta, {faltando.map((c) => (c === "foto" ? "a foto" : "o comentário")).join(" e ")}{" "}
          {faltando.length > 1 ? "são obrigatórios" : "é obrigatório"}.
        </p>
      )}

      {aceitaComentario && (valor.mostrarComentario || valor.comentario || comentarioObrigatorio) && (
        <textarea
          className={`${inputCls} mt-3`}
          rows={2}
          placeholder={comentarioObrigatorio ? "Comentário (obrigatório)" : "Comentário (opcional)"}
          value={valor.comentario}
          onChange={(e) => onChange({ ...valor, comentario: e.target.value })}
        />
      )}

      {valor.anexoPreview && (
        <div className="mt-3 flex items-center gap-3">
          {tipoDoAnexo === "video" ? (
            <video src={valor.anexoPreview} className="h-16 w-24 rounded-lg bg-black object-cover ring-1 ring-slate-200" muted />
          ) : tipoDoAnexo === "documento" ? (
            <span className="max-w-[12rem] truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
              📄 {nomeAnexo}
            </span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) ou do Storage
            <img
              src={valor.anexoPreview}
              alt="Foto anexada"
              className="h-16 w-16 rounded-lg object-cover ring-1 ring-slate-200"
            />
          )}
          <button
            type="button"
            onClick={removerAnexo}
            className="text-xs font-medium text-red-600 hover:underline"
          >
            Remover anexo
          </button>
        </div>
      )}

      {/* Só nas perguntas marcadas com "abre chamado" (infraestrutura, conserto, pintura...). */}
      {tipo === "sim_nao" && valor.resposta === "nao" && pergunta.plano_acao !== false && !chamadoEnviado && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-900">
            Precisa de chamado {paraDestino(destino)}?
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => abrirChamado(false)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                !valor.plano ? "bg-slate-600 text-white" : "border border-slate-300 bg-white text-slate-700"
              }`}
            >
              Não
            </button>
            <button
              type="button"
              onClick={() => abrirChamado(true)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                valor.plano ? "bg-amber-600 text-white" : "border border-slate-300 bg-white text-slate-700"
              }`}
            >
              Sim, preencher chamado
            </button>
          </div>
        </div>
      )}

      {valor.resposta === "nao" && valor.plano && chamadoEnviado && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-base font-bold text-emerald-800">✓ Chamado enviado {paraDestino(destino)}</p>
          <p className="text-xs text-emerald-700">Já chegou no quadro {destino === "manutencao" || destino === "ti" ? "da equipe" : "do setor"}. Não precisa fazer mais nada.</p>
          <p className="mt-1 text-sm text-emerald-900">{valor.plano.o_que_fazer}</p>
          {valor.plano.fotos.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {valor.plano.fotos.map((f) => (
                // eslint-disable-next-line @next/next/no-img-element -- foto do chamado (Storage)
                <img key={f.url} src={f.url} alt="Foto do chamado" className="h-14 w-14 rounded-lg object-cover ring-1 ring-emerald-200" />
              ))}
            </div>
          )}
          {valor.plano.token && (
            <a
              href={`/acompanhar/${valor.plano.token}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
            >
              {ICONE_DESTINO[destino]} Acompanhar chamado
            </a>
          )}
          <p className="mt-2 text-xs text-emerald-800">O item fica como Não porque o chamado já foi aberto.</p>
        </div>
      )}

      {valor.resposta === "nao" && valor.plano && !chamadoEnviado && (
        <div className="mt-3 space-y-3 rounded-xl border border-red-100 bg-red-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-red-800">Chamado {paraDestino(destino)}</p>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-red-800 ring-1 ring-red-200">
              {ICONE_DESTINO[destino]} {ROTULO_DESTINO[destino]}
            </span>
          </div>
          <p className="rounded-lg bg-white/70 px-3 py-2 text-xs text-slate-700 ring-1 ring-red-100">
            {onEnviarChamado ? (
              <>
                📤 Preencha e toque em <strong>Enviar chamado agora</strong>: ele chega {paraDestino(destino)} na hora,
                sem precisar terminar o checklist. Se não enviar, ele vai sozinho quando você concluir.
              </>
            ) : (
              <>
                📋 Este chamado vai {paraDestino(destino)} quando você <strong>concluir o checklist</strong>.
              </>
            )}
          </p>

          <div>
            <span className={labelCls}>Prioridade</span>
            <div className="grid grid-cols-3 gap-2">
              {(["baixa", "media", "alta"] as Prioridade[]).map((p) => {
                const ativa = valor.plano!.prioridade === p;
                const cor = p === "alta" ? "bg-red-600" : p === "media" ? "bg-amber-500" : "bg-slate-500";
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlano({ prioridade: p })}
                    className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                      ativa ? `${cor} text-white` : "border border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {p === "baixa" ? "Baixa" : p === "media" ? "Média" : "Alta"}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <span className={labelCls}>Local</span>
            <input
              className={inputCls}
              value={valor.plano.extras?.onde ?? ""}
              onChange={(e) => setPlano({ extras: { ...valor.plano!.extras, onde: e.target.value } })}
              placeholder="Ex.: UH 1002 - banheiro"
              maxLength={120}
            />
            <span className="mt-1 block text-xs text-slate-400">Já vem com o local do checklist. Detalhe se precisar.</span>
          </label>

          <div>
            <span className={labelCls}>Quem está solicitando?</span>
            <p className={`${inputCls} bg-slate-50 text-slate-800`}>{quemPediu}</p>
            <span className="mt-1 block text-xs text-slate-400">
              Logado: o chamado fica no seu nome e aparece em Meus chamados.
            </span>
          </div>

          <label className="block">
            <span className={labelCls}>O que precisa ser feito?</span>
            <input
              className={inputCls}
              value={valor.plano.o_que_fazer}
              onChange={(e) => setPlano({ o_que_fazer: e.target.value })}
              placeholder={EXEMPLO_PEDIDO[destino]}
              maxLength={120}
            />
          </label>

          <label className="block">
            <span className={labelCls}>
              Detalhes <span className="font-normal text-slate-400">(opcional)</span>
            </span>
            <textarea
              className={inputCls}
              rows={2}
              value={valor.plano.detalhes}
              onChange={(e) => setPlano({ detalhes: e.target.value })}
              placeholder="Qualquer informação que ajude a equipe."
            />
          </label>
          {valor.anexoPreview && (
            <p className="text-xs text-slate-500">📎 O anexo desta pergunta vai junto no chamado.</p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {camposPlano.map((c) => (
              <label key={c.campo} className={`block ${c.campo === "como" || c.campo === "por_que" ? "sm:col-span-2" : ""}`}>
                <span className={labelCls}>
                  {c.rotulo}
                  {c.obrigatorio ? " *" : ""}
                </span>
                <input
                  className={inputCls}
                  type={c.tipo === "date" ? "date" : "text"}
                  inputMode={c.tipo === "number" ? "decimal" : undefined}
                  value={valor.plano!.extras?.[c.campo] ?? ""}
                  onChange={(e) => setPlano({ extras: { ...valor.plano!.extras, [c.campo]: e.target.value } })}
                  placeholder={c.dica}
                />
              </label>
            ))}
          </div>
          <div>
            <span className={labelCls}>
              Fotos do problema <span className="font-normal text-slate-400">(até {MAX_FOTOS_CHAMADO})</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {valor.plano.fotos.map((f, i) => (
                <div key={f.url} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) ou do Storage */}
                  <img src={f.url} alt={`Foto ${i + 1} do chamado`} className="h-16 w-16 rounded-lg object-cover ring-1 ring-red-200" />
                  <button
                    type="button"
                    onClick={() => removerFoto(i)}
                    aria-label={`Tirar a foto ${i + 1}`}
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-xs font-bold text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
              {valor.plano.fotos.length < MAX_FOTOS_CHAMADO && (
                <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-red-300 bg-white text-[11px] font-medium text-red-700 hover:bg-red-100">
                  <span className="text-lg">📷</span>
                  Foto
                  <input type="file" accept="image/*" multiple className="hidden" onChange={adicionarFotos} />
                </label>
              )}
            </div>
          </div>

          {erroFoto && <p className="text-xs font-medium text-red-700">{erroFoto}</p>}

          {faltandoPlano.length > 0 || !valor.plano.o_que_fazer.trim() ? (
            <p className="border-t border-red-100 pt-3 text-xs font-medium text-red-600">
              Falta no chamado: {[...(valor.plano.o_que_fazer.trim() ? [] : ["o que precisa ser feito"]), ...faltandoPlano].join(", ")}.
            </p>
          ) : onEnviarChamado ? null : (
            <p className="border-t border-red-100 pt-3 text-xs font-semibold text-emerald-700">
              ✓ Chamado pronto. Vai {paraDestino(destino)} ao concluir o checklist.
            </p>
          )}

          {onEnviarChamado && (
            <div className="border-t border-red-100 pt-3">
              <button
                type="button"
                onClick={enviarChamado}
                disabled={enviando || faltandoPlano.length > 0 || !valor.plano.o_que_fazer.trim()}
                className="w-full rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {enviando ? "⏳ Enviando chamado…" : `📤 Enviar chamado agora ${paraDestino(destino)}`}
              </button>
              {erroEnvio ? (
                <p className="mt-2 text-xs font-medium text-red-700">⚠️ Não enviou: {erroEnvio}</p>
              ) : (
                <p className="mt-2 text-center text-[11px] text-slate-500">
                  Se preferir, deixe para depois: ele vai sozinho ao concluir o checklist.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Até este tanto de nomes aparece em botões; mais que isso vira lista. */
const MAX_BOTOES_PESSOA = 12;

/**
 * Escolhe uma pessoa da equipe do setor. Sem ninguém cadastrado, deixa escrever o
 * nome (para não travar o registro) e avisa onde cadastrar.
 */
function EscolhaPessoa({
  pessoas,
  valor,
  bloqueado,
  onEscolher,
}: {
  pessoas: string[];
  valor: string;
  bloqueado: boolean;
  onEscolher: (nome: string) => void;
}) {
  // Nome já salvo que saiu da lista (ex.: colaborador desativado) continua aparecendo.
  const nomes = valor && !pessoas.includes(valor) ? [valor, ...pessoas] : pessoas;
  if (pessoas.length === 0) {
    return (
      <div className="space-y-1.5">
        <input
          className={inputCls}
          disabled={bloqueado}
          value={valor}
          onChange={(e) => onEscolher(e.target.value)}
          placeholder="Escreva o nome"
        />
        <p className="text-xs text-amber-700">
          Ninguém cadastrado no setor desta pergunta. O líder cadastra em Cadastros › Colaboradores.
        </p>
      </div>
    );
  }
  if (nomes.length > MAX_BOTOES_PESSOA) {
    return (
      <select className={inputCls} disabled={bloqueado} value={valor} onChange={(e) => onEscolher(e.target.value)}>
        <option value="">Selecione…</option>
        {nomes.map((nome) => (
          <option key={nome} value={nome}>
            {nome}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {nomes.map((nome) => (
        <button
          key={nome}
          type="button"
          disabled={bloqueado}
          onClick={() => onEscolher(nome)}
          className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition disabled:opacity-50 ${
            valor === nome ? "border-brand-400 bg-brand-50" : "border-slate-200 bg-white hover:border-brand-300"
          }`}
        >
          <Inicial nome={nome} />
          <span className="min-w-0 break-words font-medium text-slate-800">{nome}</span>
          {valor === nome && <span className="ml-auto text-brand-600">✓</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * Lista aberta: digita e as opções vão filtrando (sem acento e sem maiúscula). Se não
 * tiver, usa o que foi digitado; a opção nova entra na lista quando salvar.
 */
function ListaComBusca({
  opcoes,
  valor,
  bloqueado,
  onEscolher,
}: {
  opcoes: readonly string[];
  valor: string;
  bloqueado: boolean;
  onEscolher: (opcao: string) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const idLista = useId();
  const existente = opcaoExistente(opcoes, valor);
  const nova = existente ? "" : limparOpcao(valor);
  // Já escolheu uma da lista: ao abrir de novo mostra todas, para trocar fácil.
  const sugestoes = existente === valor ? [...opcoes] : filtrarOpcoes(opcoes, valor);

  function escolher(opcao: string) {
    onEscolher(opcao);
    setAberta(false);
  }

  return (
    <div>
      <input
        className={inputCls}
        role="combobox"
        aria-expanded={aberta}
        aria-controls={idLista}
        aria-autocomplete="list"
        disabled={bloqueado}
        value={valor}
        placeholder="Digite para buscar (ou escreva uma nova)"
        onFocus={() => setAberta(true)}
        onChange={(e) => {
          onEscolher(e.target.value);
          setAberta(true);
        }}
        onBlur={() => {
          setAberta(false);
          // Escreveu igual a uma da lista: fica a grafia da lista.
          if (existente && existente !== valor) onEscolher(existente);
        }}
      />
      {aberta && (nova || sugestoes.length > 0) && (
        <ul id={idLista} role="listbox" className="mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-sm">
          {sugestoes.map((o) => (
            <li key={o}>
              <button
                type="button"
                role="option"
                aria-selected={o === valor}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => escolher(o)}
                className={`w-full px-3 py-2.5 text-left text-sm hover:bg-slate-50 ${o === valor ? "font-semibold text-brand-700" : "text-slate-700"}`}
              >
                {o}
              </button>
            </li>
          ))}
          {nova && (
            <li>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => escolher(nova)}
                className="w-full px-3 py-2.5 text-left text-sm font-semibold text-brand-700 hover:bg-brand-50"
              >
                + Usar “{nova}” (nova)
              </button>
            </li>
          )}
        </ul>
      )}
      {!aberta && nova && <p className="mt-1 text-xs text-brand-700">Nova opção: entra na lista quando salvar.</p>}
    </div>
  );
}
