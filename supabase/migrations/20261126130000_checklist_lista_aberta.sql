-- Checklist: lista que aceita opção nova + ajustes do registro da Recreação.
--   * gov_perguntas.aceita_nova_opcao: na pergunta "Lista (uma opção)", quem preenche
--     busca enquanto digita e, se não achar, escreve uma opção nova. Ao salvar, a opção
--     nova entra na lista (para aparecer nos próximos), pela função gov_adicionar_opcao.
--   * Recreação - Registro de atividade: nenhuma pergunta aceita comentário; só
--     "Observações" aceita anexo. "Atividade executada" aceita opção nova e perde o
--     "Outra (escreva em observações)" (agora é só digitar a atividade).
-- Pode rodar de novo.

ALTER TABLE public.gov_perguntas
  ADD COLUMN IF NOT EXISTS aceita_nova_opcao boolean NOT NULL DEFAULT false;

-- Põe uma opção nova na lista da pergunta. Qualquer pessoa que enxerga o checklist pode
-- (o aplicador não edita perguntas), mas só em pergunta marcada para aceitar opção nova.
-- Devolve a lista como ficou.
CREATE OR REPLACE FUNCTION public.gov_adicionar_opcao(p_pergunta_id uuid, p_opcao text)
RETURNS text[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_opcao text := btrim(regexp_replace(coalesce(p_opcao, ''), '\s+', ' ', 'g'));
  v_processo uuid;
  v_aceita boolean;
  v_tipo text;
  v_opcoes text[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Entre no sistema para salvar.' USING ERRCODE = '42501';
  END IF;
  IF v_opcao = '' OR length(v_opcao) > 80 THEN
    RAISE EXCEPTION 'A opção precisa ter de 1 a 80 letras.' USING ERRCODE = '22023';
  END IF;

  SELECT s.processo_id, q.aceita_nova_opcao, q.tipo, q.opcoes
    INTO v_processo, v_aceita, v_tipo, v_opcoes
  FROM public.gov_perguntas q
  JOIN public.gov_secoes s ON s.id = q.secao_id
  WHERE q.id = p_pergunta_id
  FOR UPDATE OF q;

  IF v_processo IS NULL OR NOT private.gov_ve_processo(v_processo) THEN
    RAISE EXCEPTION 'Pergunta não encontrada.' USING ERRCODE = '42501';
  END IF;
  IF NOT v_aceita OR v_tipo <> 'selecao_unica' THEN
    RAISE EXCEPTION 'Esta pergunta não aceita opção nova.' USING ERRCODE = '42501';
  END IF;

  -- Já existe (sem diferenciar maiúscula/minúscula): não repete.
  IF EXISTS (SELECT 1 FROM unnest(v_opcoes) o WHERE lower(o) = lower(v_opcao)) THEN
    RETURN v_opcoes;
  END IF;
  IF coalesce(array_length(v_opcoes, 1), 0) >= 300 THEN
    RAISE EXCEPTION 'A lista já tem 300 opções. Peça ao líder para organizar.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.gov_perguntas
  SET opcoes = array_append(opcoes, v_opcao)
  WHERE id = p_pergunta_id
  RETURNING opcoes INTO v_opcoes;
  RETURN v_opcoes;
END;
$$;

REVOKE ALL ON FUNCTION public.gov_adicionar_opcao(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gov_adicionar_opcao(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.gov_adicionar_opcao(uuid, text) TO authenticated;

-- Registro da Recreação.
DO $$
DECLARE
  v_processo uuid;
BEGIN
  SELECT id INTO v_processo FROM public.gov_processos WHERE codigo_origem = 'vivaz-recreacao-registro';
  IF v_processo IS NULL THEN
    RETURN;
  END IF;

  -- Comentário em nenhuma; anexo só em Observações.
  UPDATE public.gov_perguntas q
  SET permite_comentario = false,
      permite_foto = (q.chave = 'observacoes' OR (q.chave IS NULL AND q.texto ILIKE 'observa%'))
  FROM public.gov_secoes s
  WHERE s.id = q.secao_id AND s.processo_id = v_processo;

  -- Atividade: digita, a lista filtra; atividade nova entra na lista.
  UPDATE public.gov_perguntas q
  SET aceita_nova_opcao = true,
      opcoes = array_remove(q.opcoes, 'Outra (escreva em observações)')
  FROM public.gov_secoes s
  WHERE s.id = q.secao_id AND s.processo_id = v_processo
    AND (q.chave = 'atividade' OR (q.chave IS NULL AND q.texto ILIKE 'atividade%'))
    AND q.tipo = 'selecao_unica';
END $$;

-- Confere.
SELECT q.ordem, q.texto, q.tipo, q.permite_comentario AS comentario, q.permite_foto AS anexo,
       q.aceita_nova_opcao AS digita_nova, coalesce(array_length(q.opcoes, 1), 0) AS opcoes
FROM public.gov_perguntas q
JOIN public.gov_secoes s ON s.id = q.secao_id
JOIN public.gov_processos p ON p.id = s.processo_id AND p.codigo_origem = 'vivaz-recreacao-registro'
ORDER BY s.ordem, q.ordem;
