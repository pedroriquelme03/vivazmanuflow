"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  COOKIE_SESSAO,
  INTERVALO_SINAL_MS,
  dispositivoCurto,
  nomeDaTela,
  telaRegistravel,
} from "@/lib/atividade";

function lerCookie(nome: string): string | null {
  const achado = document.cookie.split("; ").find((c) => c.startsWith(`${nome}=`));
  return achado ? decodeURIComponent(achado.slice(nome.length + 1)) : null;
}

function gravarCookie(nome: string, valor: string) {
  document.cookie = `${nome}=${encodeURIComponent(valor)}; path=/; max-age=86400; SameSite=Lax`;
}

/**
 * Logs de uso (Admin → Logs). Enquanto a pessoa logada está com o sistema
 * aberto e visível, avisa a cada minuto ("ainda estou aqui") e registra cada
 * tela aberta. Não mostra nada; se der erro (ex.: SQL ainda não rodado), ignora.
 */
export function RegistroUso() {
  const pathname = usePathname();
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  const logadoRef = useRef(false);
  const ultimaTelaRef = useRef<string | null>(null);
  const pathRef = useRef(pathname);

  function cliente() {
    supabaseRef.current ??= createClient();
    return supabaseRef.current;
  }

  async function sinal(): Promise<string | null> {
    if (!logadoRef.current || document.visibilityState !== "visible") return null;
    const { data, error } = await cliente().rpc("sessao_sinal", {
      p_sessao: lerCookie(COOKIE_SESSAO) ?? undefined,
      p_pagina: pathRef.current,
      p_dispositivo: dispositivoCurto(navigator.userAgent),
    });
    if (error || !data) return null;
    gravarCookie(COOKIE_SESSAO, data);
    return data;
  }

  async function registrarTela(caminho: string) {
    if (!logadoRef.current || !telaRegistravel(caminho)) return;
    if (ultimaTelaRef.current === caminho) return;
    ultimaTelaRef.current = caminho;
    const sessao = await sinal();
    await cliente().rpc("registrar_atividade", {
      p_tipo: "pagina",
      p_acao: `Abriu a tela ${nomeDaTela(caminho)}`,
      p_pagina: caminho,
      p_sessao: sessao ?? undefined,
    });
  }

  // Descobre se há alguém logado e acompanha login/logout.
  useEffect(() => {
    const supabase = cliente();
    let ativo = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!ativo) return;
      logadoRef.current = Boolean(data.session);
      void registrarTela(pathRef.current);
    });
    const { data: escuta } = supabase.auth.onAuthStateChange((evento, sessao) => {
      logadoRef.current = Boolean(sessao);
      if (evento === "SIGNED_OUT") ultimaTelaRef.current = null;
    });

    const timer = window.setInterval(() => void sinal(), INTERVALO_SINAL_MS);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void sinal();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      ativo = false;
      escuta.subscription.unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cada tela nova vira uma linha no histórico.
  useEffect(() => {
    pathRef.current = pathname;
    void registrarTela(pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return null;
}
