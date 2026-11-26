-- Checklist: modelo de checklist.
--   * gov_processos.modelo:
--       'checklist' — avaliação (nota, quem é avaliado, onde se aplica, chamado no "Não");
--       'registro'  — só anota dados (ex.: atividades da Recreação): sem nota, sem
--                     avaliado, sem local; preenche e já pode registrar outro.
--   * Novo tipo de pergunta 'pessoa': escolhe alguém dos colaboradores de um setor (ex.: o
--     responsável pela atividade). Por padrão o setor do checklist; dá para escolher outro.
--   * Recreação - Registro de atividade vira 'registro' e ganha (ou ajeita) a pergunta
--     "Responsável" em 2º lugar, do tipo pessoa, com a chave 'responsavel' para as métricas.
-- Pode rodar de novo.

-- Tipo novo de pergunta: pessoa da equipe.
ALTER TABLE public.gov_perguntas DROP CONSTRAINT IF EXISTS gov_perguntas_tipo_check;
ALTER TABLE public.gov_perguntas
  ADD CONSTRAINT gov_perguntas_tipo_check CHECK (tipo IN (
    'sim_nao', 'carinhas', 'texto_curto', 'texto_longo', 'numero', 'decimal',
    'porcentagem', 'data', 'mes_ano', 'hora', 'selecao_unica', 'selecao_multipla', 'pessoa'
  ));

-- De qual setor a pergunta "pessoa" puxa a lista (vazio = o setor do próprio checklist).
ALTER TABLE public.gov_perguntas
  ADD COLUMN IF NOT EXISTS pessoas_setor_id uuid REFERENCES public.gov_setores(id) ON DELETE SET NULL;

ALTER TABLE public.gov_processos
  ADD COLUMN IF NOT EXISTS modelo text NOT NULL DEFAULT 'checklist';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gov_processos_modelo_check') THEN
    ALTER TABLE public.gov_processos
      ADD CONSTRAINT gov_processos_modelo_check CHECK (modelo IN ('checklist', 'registro'));
  END IF;
END $$;

DO $$
DECLARE
  v_processo uuid;
  v_secao uuid;
  v_resp uuid;
BEGIN
  SELECT id INTO v_processo FROM public.gov_processos WHERE codigo_origem = 'vivaz-recreacao-registro';
  IF v_processo IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.gov_processos
  SET modelo = 'registro', usa_acomodacao = false, avaliado = 'colaborador'
  WHERE id = v_processo;

  SELECT id INTO v_secao FROM public.gov_secoes WHERE processo_id = v_processo ORDER BY ordem LIMIT 1;
  IF v_secao IS NULL THEN
    RETURN;
  END IF;

  -- O "Responsável" que já foi criado à mão no editor (ou o da chave), se existir.
  SELECT q.id INTO v_resp
  FROM public.gov_perguntas q
  JOIN public.gov_secoes s ON s.id = q.secao_id AND s.processo_id = v_processo
  WHERE q.chave = 'responsavel' OR q.texto ILIKE 'respons%'
  ORDER BY (q.chave = 'responsavel') DESC NULLS LAST, q.ordem
  LIMIT 1;

  IF v_resp IS NULL THEN
    INSERT INTO public.gov_perguntas (secao_id, texto, ordem, tipo, opcoes, obrigatoria, plano_acao, permite_foto, permite_comentario, chave, dica)
    VALUES (v_secao, 'Responsável', 2, 'pessoa', '{}', true, false, false, false, 'responsavel',
            'Quem conduziu a atividade (lista de colaboradores do setor).')
    RETURNING id INTO v_resp;
  ELSE
    UPDATE public.gov_perguntas
    SET tipo = 'pessoa', chave = 'responsavel', secao_id = v_secao, obrigatoria = true, plano_acao = false
    WHERE id = v_resp;
  END IF;

  -- Ordem: a atividade em 1º, o responsável em 2º e o resto depois, na ordem que já estava.
  WITH ordenadas AS (
    SELECT q.id,
           row_number() OVER (
             ORDER BY CASE WHEN q.id = v_resp THEN 1 ELSE 0 END, q.ordem, q.criado_em
           ) AS pos,
           q.id = v_resp AS eh_resp
    FROM public.gov_perguntas q
    WHERE q.secao_id = v_secao
  ),
  primeira AS (
    SELECT id FROM ordenadas WHERE NOT eh_resp ORDER BY pos LIMIT 1
  )
  UPDATE public.gov_perguntas q
  SET ordem = CASE
    WHEN q.id = (SELECT id FROM primeira) THEN 1
    WHEN q.id = v_resp THEN 2
    ELSE (SELECT o.pos FROM ordenadas o WHERE o.id = q.id) + 1
  END
  WHERE q.secao_id = v_secao;
END $$;

-- Confere: perguntas do registro da Recreação na ordem.
SELECT q.ordem, q.texto, q.tipo, q.chave
FROM public.gov_perguntas q
JOIN public.gov_secoes s ON s.id = q.secao_id
JOIN public.gov_processos p ON p.id = s.processo_id AND p.codigo_origem = 'vivaz-recreacao-registro'
ORDER BY s.ordem, q.ordem;
