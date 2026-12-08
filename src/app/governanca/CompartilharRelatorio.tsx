"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { formatDataHora } from "@/lib/governanca";
import { dadosParaCompartilhar, enviarRelatorioPara } from "./relatorio-actions";
import { btnPequeno, btnPrimario, cardCls, inputCls } from "./ui";

export type EnvioAutomatico = {
  /** E-mails cadastrados no modelo do checklist. */
  emails: string[];
  enviadoEm: string | null;
  erro: string | null;
};

/**
 * "Compartilhar relatório": WhatsApp, compartilhar do celular, copiar o link e
 * enviar por e-mail para quem a pessoa escolher. O link abre sem login (30 dias).
 * Sem `link`, busca no servidor (tela de fim do checklist).
 */
export function CompartilharRelatorio({
  inspecaoId,
  link: linkInicial,
  mensagem: mensagemInicial,
  linkValido = true,
  envio,
  avisoEnvio,
}: {
  inspecaoId: string;
  link?: string;
  mensagem?: string;
  linkValido?: boolean;
  envio?: EnvioAutomatico;
  /** Resultado do envio automático que acabou de rodar (tela de fim). */
  avisoEnvio?: { ok: boolean; mensagem: string } | null;
}) {
  const [dados, setDados] = useState(
    linkInicial && mensagemInicial ? { link: linkInicial, mensagem: mensagemInicial } : null,
  );
  const [falhou, setFalhou] = useState(false);
  const [emails, setEmails] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  // Celular tem "compartilhar" do sistema; no servidor e no PC sem suporte, não.
  const podeCompartilhar = useSyncExternalStore(
    semMudancas,
    () => typeof navigator.share === "function",
    () => false,
  );

  useEffect(() => {
    if (dados) return;
    let vivo = true;
    dadosParaCompartilhar(inspecaoId)
      .then((d) => {
        if (!vivo) return;
        if (d) setDados({ link: d.link, mensagem: d.mensagem });
        else setFalhou(true);
      })
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
    };
  }, [dados, inspecaoId]);

  if (!linkValido) {
    return (
      <div className={`${cardCls} mb-4 text-sm text-slate-500`}>
        O link do relatório expirou (vale 30 dias depois de finalizar). Use o botão “Relatório PDF” para baixar.
      </div>
    );
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setResultado(null);
    try {
      const r = await enviarRelatorioPara(inspecaoId, emails);
      setResultado(r);
      if (r.ok) setEmails("");
    } catch {
      setResultado({ ok: false, mensagem: "Não deu para enviar agora. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  async function copiar() {
    if (!dados) return;
    try {
      await navigator.clipboard.writeText(dados.link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      window.prompt("Copie o link:", dados.link);
    }
  }

  async function compartilhar() {
    if (!dados) return;
    try {
      await navigator.share({ title: "Relatório do checklist", text: dados.mensagem });
    } catch {
      // A pessoa fechou a janela de compartilhar: nada a fazer.
    }
  }

  return (
    <div className={`${cardCls} mb-4 text-left print:hidden`}>
      <h3 className="text-sm font-semibold text-slate-800">Compartilhar relatório</h3>
      <p className="mt-0.5 text-xs text-slate-500">Quem recebe abre o relatório com as fotos sem precisar de login. O link vale 30 dias.</p>

      <StatusEnvio envio={envio} aviso={avisoEnvio ?? null} />

      {falhou ? (
        <p className="mt-3 text-sm text-red-700">Não deu para preparar o link agora. Abra o resumo do checklist e tente de novo.</p>
      ) : !dados ? (
        <p className="mt-3 text-sm text-slate-500">Preparando o link…</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(dados.mensagem)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-2 text-sm font-semibold text-white hover:brightness-95"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden>
                <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3c-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" />
              </svg>
              WhatsApp
            </a>
            {podeCompartilhar && (
              <button type="button" onClick={compartilhar} className={btnPequeno}>
                Compartilhar…
              </button>
            )}
            <button type="button" onClick={copiar} className={btnPequeno}>
              {copiado ? "Link copiado ✓" : "Copiar link"}
            </button>
          </div>

          <form onSubmit={enviar} className="mt-4">
            <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor={`emails-${inspecaoId}`}>
              Enviar por e-mail
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id={`emails-${inspecaoId}`}
                type="text"
                inputMode="email"
                autoComplete="email"
                placeholder="nome@vivazcataratas.com.br (vários: separe por vírgula)"
                className={`${inputCls} flex-1`}
                value={emails}
                onChange={(e) => setEmails(e.target.value)}
              />
              <button type="submit" disabled={enviando || !emails.trim()} className={`${btnPrimario} sm:w-auto`}>
                {enviando ? "Enviando…" : "Enviar"}
              </button>
            </div>
            {resultado && (
              <p className={`mt-2 text-xs ${resultado.ok ? "text-emerald-700" : "text-red-700"}`}>{resultado.mensagem}</p>
            )}
          </form>
        </>
      )}
    </div>
  );
}

const semMudancas = () => () => {};

function StatusEnvio({ envio, aviso }: { envio?: EnvioAutomatico; aviso: { ok: boolean; mensagem: string } | null }) {
  if (aviso) {
    return (
      <p className={`mt-3 rounded-lg px-3 py-2 text-xs ${aviso.ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
        ✉ {aviso.mensagem}
      </p>
    );
  }
  if (!envio || envio.emails.length === 0) return null;
  if (envio.enviadoEm) {
    return (
      <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        ✉ Enviado automaticamente para {envio.emails.join(", ")} em {formatDataHora(envio.enviadoEm)}.
      </p>
    );
  }
  return (
    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
      ✉ O envio automático para {envio.emails.join(", ")} não saiu{envio.erro ? `: ${envio.erro}` : "."} Dá para enviar abaixo.
    </p>
  );
}
