"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESSAO } from "@/lib/atividade";
import { createClient } from "@/lib/supabase/server";

export async function logout() {
  const supabase = await createClient();
  const cookieStore = await cookies();
  const sessao = cookieStore.get(COOKIE_SESSAO)?.value;
  // Logs de uso: marca a saída antes de perder o login. Se falhar, sai igual.
  await Promise.allSettled([
    supabase.rpc("registrar_atividade", {
      p_tipo: "logout",
      p_acao: "Saiu do sistema",
      p_sessao: sessao,
    }),
    sessao ? supabase.rpc("sessao_encerrar", { p_sessao: sessao }) : Promise.resolve(),
  ]);
  cookieStore.delete(COOKIE_SESSAO);
  await supabase.auth.signOut();
  redirect("/login");
}
