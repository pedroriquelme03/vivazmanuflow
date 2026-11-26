import { createClient } from "@/lib/supabase/server";
import { exigirGovernanca } from "@/lib/governanca-acesso";
import { MIGRATION_HINT_GOV, erroSchemaGov } from "@/lib/governanca";
import { notaPonderada } from "@/lib/checklist-regras";
import { fechamentoDoMes, mediaGeral } from "@/lib/checklist-fechamento";
import { GovernancaShell } from "../../GovernancaShell";
import { carregarSetores } from "../../setores-dados";
import { AbasRelatorios, Erro, Titulo } from "../../ui";
import { FechamentoMes, type DetalheChecklist } from "./FechamentoMes";

export const dynamic = "force-dynamic";

const RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const POR_PAGINA = 500;

/** Mês atual em Foz do Iguaçu, "aaaa-mm". */
function mesAtual() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()).slice(0, 7);
}

/** Primeiro dia do mês e do mês seguinte ("aaaa-mm-dd"), pela data do checklist. */
function limitesDoMes(mes: string) {
  const [ano, m] = mes.split("-").map(Number);
  const seguinte = m === 12 ? `${ano + 1}-01` : `${ano}-${String(m + 1).padStart(2, "0")}`;
  return { inicio: `${mes}-01`, fim: `${seguinte}-01` };
}

export default async function FechamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; setor?: string }>;
}) {
  const { perfil, papel } = await exigirGovernanca("/governanca/admin/fechamento", true);
  const { mes: bruto, setor: setorBruto } = await searchParams;
  const mes = bruto && RE_MES.test(bruto) ? bruto : mesAtual();
  const { inicio, fim } = limitesDoMes(mes);

  const supabase = await createClient();
  // O banco devolve no máximo 1000 linhas por vez: busca em páginas.
  async function buscar() {
    const todas = [];
    for (let de = 0; ; de += POR_PAGINA) {
      const { data, error } = await supabase
        .from("gov_inspecoes")
        .select(
          "id, data_referencia, camareira_id, gov_processos(nome), gov_acomodacoes(numero, tipo), gov_camareiras(nome, setor_id), usuarios(nome), gov_respostas(resposta, pergunta_peso)",
        )
        .eq("status", "finalizada")
        .not("camareira_id", "is", null)
        .gte("data_referencia", inicio)
        .lt("data_referencia", fim)
        .order("data_referencia")
        .order("id")
        .range(de, de + POR_PAGINA - 1);
      if (error) return { dados: todas, error };
      todas.push(...(data ?? []));
      if (!data || data.length < POR_PAGINA) return { dados: todas, error: null };
    }
  }
  const [{ dados, error }, { setores, propriedades }] = await Promise.all([buscar(), carregarSetores(supabase)]);

  const setor = setorBruto && setores.some((s) => s.id === setorBruto) ? setorBruto : "";
  const nomeSetor = new Map(setores.map((s) => [s.id, s.nome]));
  const vistorias = dados
    .filter((i) => !setor || i.gov_camareiras?.setor_id === setor)
    .map((i) => ({
      colaboradorId: i.camareira_id ?? "",
      colaborador: i.gov_camareiras?.nome ?? "Sem nome",
      setor: nomeSetor.get(i.gov_camareiras?.setor_id ?? "") ?? null,
      // A mesma nota do fim do checklist (com o peso das perguntas).
      nota: notaPonderada(i.gov_respostas.map((r) => ({ resposta: r.resposta, peso: Number(r.pergunta_peso ?? 1) }))),
      nao: i.gov_respostas.filter((r) => r.resposta === "nao").length,
      data: i.data_referencia,
      checklist: i.gov_processos?.nome ?? "Checklist",
      local: i.gov_acomodacoes ? `${i.gov_acomodacoes.tipo === "area" ? "" : "UH "}${i.gov_acomodacoes.numero}` : "",
      aplicador: i.usuarios?.nome ?? "",
    }));
  const linhas = fechamentoDoMes(vistorias);
  const detalhes: DetalheChecklist[] = vistorias
    .filter((v) => v.nota !== null)
    .map((v) => ({
      colaborador: v.colaborador,
      setor: v.setor ?? "",
      data: v.data,
      checklist: v.checklist,
      local: v.local,
      aplicador: v.aplicador,
      nao: v.nao,
      nota: v.nota as number,
    }));

  return (
    <GovernancaShell perfil={perfil} papel={papel} largo>
      <AbasRelatorios atual="fechamento" />
      <Titulo
        titulo="Fechamento do mês"
        subtitulo="Média das notas de cada colaborador no mês, pronta para a planilha de produtividade do RH."
      />
      <Erro
        texto={error && erroSchemaGov(error.message, error.code) ? MIGRATION_HINT_GOV : error?.message ?? null}
      />
      <FechamentoMes
        mes={mes}
        setor={setor}
        setores={setores.map((s) => ({
          id: s.id,
          // Mesmo nome em duas unidades (ex.: A&B): mostra a unidade junto.
          nome:
            setores.filter((o) => o.nome === s.nome).length > 1
              ? `${s.nome} · ${propriedades.find((p) => p.id === s.propriedade_id)?.nome ?? "outra unidade"}`
              : s.nome,
        }))}
        linhas={linhas}
        detalhes={detalhes}
        media={mediaGeral(linhas)}
      />
    </GovernancaShell>
  );
}
