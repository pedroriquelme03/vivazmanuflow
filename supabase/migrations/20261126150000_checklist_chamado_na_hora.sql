-- Chamado para manutenção pelo checklist: enviar na hora, com fotos, e ver a situação.
--   * gov_planos_acao.fotos: fotos do problema tiradas no chamado (vão junto para a Manutenção,
--     além do anexo da pergunta).
--   * gov_enviar_chamado(plano): o botão "Enviar chamado" abre o chamado na hora, sem esperar
--     finalizar o checklist. O que não for enviado continua abrindo ao finalizar (gatilho).
--   * gov_situacao_chamados(planos): a Governança vê se a Manutenção já concluiu o chamado.
-- Precisa de 20261118120000_chamado_do_checklist.sql. Pode rodar de novo.

ALTER TABLE public.gov_planos_acao
  ADD COLUMN IF NOT EXISTS fotos text[] NOT NULL DEFAULT '{}';

-- A função ganha o plano opcional (só ele) e as fotos do chamado.
DROP FUNCTION IF EXISTS private.gov_abrir_chamados_inspecao(uuid);

CREATE OR REPLACE FUNCTION private.gov_abrir_chamados_inspecao(p_inspecao_id uuid, p_plano_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_insp record;
  v_plano record;
  v_usuario record;
  v_propriedade uuid;
  v_solicitante uuid;
  v_onde text;
  v_local text;
  v_titulo text;
  v_descricao text;
  v_anexos jsonb;
  v_demanda uuid;
  v_token text;
  v_abertos integer := 0;
BEGIN
  SELECT i.id, i.inspetor_id, p.nome AS checklist, a.numero AS uh, a.tipo AS tipo_uh,
         a.propriedade_id AS propriedade_local, c.nome AS camareira
    INTO v_insp
  FROM public.gov_inspecoes i
  JOIN public.gov_processos p ON p.id = i.processo_id
  LEFT JOIN public.gov_acomodacoes a ON a.id = i.acomodacao_id
  LEFT JOIN public.gov_camareiras c ON c.id = i.camareira_id
  WHERE i.id = p_inspecao_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  -- Quem fez a vistoria é o solicitante do chamado.
  SELECT u.nome, u.propriedade_id INTO v_usuario
  FROM public.usuarios u
  WHERE u.id = v_insp.inspetor_id;

  v_propriedade := coalesce(v_insp.propriedade_local, v_usuario.propriedade_id);
  IF v_propriedade IS NULL THEN
    SELECT pr.id INTO v_propriedade
    FROM public.propriedades pr
    WHERE pr.ativo
    ORDER BY pr.criado_em
    LIMIT 1;
  END IF;
  IF v_propriedade IS NULL OR v_usuario.nome IS NULL THEN
    RAISE WARNING 'Checklist % sem propriedade ou inspetor para abrir chamado', p_inspecao_id;
    RETURN 0;
  END IF;

  SELECT s.id INTO v_solicitante
  FROM public.solicitantes s
  WHERE s.propriedade_id = v_propriedade
    AND lower(trim(s.nome)) = lower(trim(v_usuario.nome))
  ORDER BY s.ativo DESC, s.criado_em
  LIMIT 1;
  IF v_solicitante IS NULL THEN
    INSERT INTO public.solicitantes (nome, propriedade_id)
    VALUES (trim(v_usuario.nome), v_propriedade)
    RETURNING id INTO v_solicitante;
  END IF;

  v_onde := CASE
    WHEN v_insp.uh IS NULL THEN NULL
    WHEN v_insp.tipo_uh = 'area' THEN v_insp.uh
    ELSE 'UH ' || v_insp.uh
  END;

  FOR v_plano IN
    SELECT pa.id, pa.prioridade, pa.o_que_fazer, pa.quem_vai_fazer, pa.quem_pediu, pa.observacao,
           pa.onde, pa.fotos, r.pergunta_texto, r.secao_nome, r.comentario, r.anexo_url
    FROM public.gov_planos_acao pa
    JOIN public.gov_respostas r ON r.id = pa.resposta_id
    WHERE r.inspecao_id = p_inspecao_id
      AND (p_plano_id IS NULL OR pa.id = p_plano_id)
      AND pa.demanda_id IS NULL
      AND pa.resolvido_em IS NULL
    ORDER BY r.secao_ordem, r.pergunta_ordem
  LOOP
    BEGIN
      v_local := coalesce(nullif(trim(v_plano.onde), ''), v_onde);
      v_titulo := left(
        coalesce(v_local || ' - ', '') || trim(v_plano.o_que_fazer),
        150
      );
      v_descricao := concat_ws(E'\n',
        'Aberto pelo checklist "' || v_insp.checklist || '".',
        'Item reprovado: ' || v_plano.pergunta_texto,
        CASE WHEN v_plano.secao_nome IS NOT NULL THEN 'Seção: ' || v_plano.secao_nome END,
        CASE WHEN v_local IS NOT NULL THEN 'Local: ' || v_local END,
        CASE WHEN v_insp.camareira IS NOT NULL THEN 'Colaborador avaliado: ' || v_insp.camareira END,
        'O que fazer: ' || v_plano.o_que_fazer,
        CASE WHEN v_plano.quem_vai_fazer IS NOT NULL THEN 'Quem vai fazer: ' || v_plano.quem_vai_fazer END,
        CASE WHEN v_plano.quem_pediu IS NOT NULL THEN 'Quem pediu: ' || v_plano.quem_pediu END,
        CASE WHEN v_plano.comentario IS NOT NULL THEN 'Comentário: ' || v_plano.comentario END,
        CASE WHEN v_plano.observacao IS NOT NULL THEN 'Detalhes: ' || v_plano.observacao END
      );
      -- Anexo da pergunta (foto, vídeo ou documento) + fotos tiradas no chamado.
      v_anexos := CASE
        WHEN v_plano.anexo_url IS NULL THEN '[]'::jsonb
        WHEN v_plano.anexo_url ~* '\.(pdf|docx?|xlsx?|csv|pptx?|txt|odt|ods)($|\?)'
          THEN jsonb_build_array(jsonb_build_object('url', v_plano.anexo_url, 'tipo', 'documento'))
        WHEN v_plano.anexo_url ~* '\.(mp4|mov|webm|m4v|3gp|avi|mkv)($|\?)'
          THEN jsonb_build_array(jsonb_build_object('url', v_plano.anexo_url, 'tipo', 'video'))
        ELSE jsonb_build_array(jsonb_build_object('url', v_plano.anexo_url, 'tipo', 'foto'))
      END || coalesce(
        (SELECT jsonb_agg(jsonb_build_object('url', f, 'tipo', 'foto'))
         FROM unnest(v_plano.fotos) f
         WHERE nullif(trim(f), '') IS NOT NULL),
        '[]'::jsonb
      );

      SELECT a.demanda_id, a.token::text
        INTO v_demanda, v_token
      FROM public.abrir_demanda(
        p_solicitante_id => v_solicitante,
        p_titulo => v_titulo,
        p_descricao => v_descricao,
        p_prioridade => v_plano.prioridade::public.demanda_prioridade,
        p_anexos => v_anexos
      ) a;

      -- Garante o quadro da Manutenção, quem abriu e o local do chamado.
      UPDATE public.demandas
      SET ambiente = 'manutencao'::public.ambiente_equipe,
          aberto_por = coalesce(aberto_por, v_insp.inspetor_id),
          sublocal = coalesce(v_local, sublocal)
      WHERE id = v_demanda;

      UPDATE public.gov_planos_acao
      SET demanda_id = v_demanda, chamado_token = v_token
      WHERE id = v_plano.id;

      v_abertos := v_abertos + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Chamado do checklist % não abriu: %', v_plano.id, SQLERRM;
    END;
  END LOOP;

  RETURN v_abertos;
END;
$$;

REVOKE ALL ON FUNCTION private.gov_abrir_chamados_inspecao(uuid, uuid) FROM PUBLIC;

-- O gatilho de finalizar continua igual (chama a função só com o checklist).
CREATE OR REPLACE FUNCTION private.gov_inspecao_finalizada_abre_chamados()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'finalizada' AND OLD.status IS DISTINCT FROM 'finalizada' THEN
    BEGIN
      PERFORM private.gov_abrir_chamados_inspecao(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Checklist % não abriu chamados: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

-- Botão "Enviar chamado": abre na hora o chamado deste plano. Só quem está fazendo o
-- checklist (e ainda pode mexer nele). Já enviado: devolve o mesmo chamado.
CREATE OR REPLACE FUNCTION public.gov_enviar_chamado(p_plano_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inspecao uuid;
  v_demanda uuid;
  v_token text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Entre no sistema para enviar.' USING ERRCODE = '42501';
  END IF;

  SELECT r.inspecao_id, pa.demanda_id, pa.chamado_token
    INTO v_inspecao, v_demanda, v_token
  FROM public.gov_planos_acao pa
  JOIN public.gov_respostas r ON r.id = pa.resposta_id
  WHERE pa.id = p_plano_id;

  IF v_inspecao IS NULL OR NOT private.gov_edita_inspecao(v_inspecao) THEN
    RAISE EXCEPTION 'Chamado não encontrado.' USING ERRCODE = '42501';
  END IF;

  IF v_demanda IS NULL THEN
    PERFORM private.gov_abrir_chamados_inspecao(v_inspecao, p_plano_id);
    SELECT pa.demanda_id, pa.chamado_token INTO v_demanda, v_token
    FROM public.gov_planos_acao pa
    WHERE pa.id = p_plano_id;
  END IF;

  IF v_demanda IS NULL THEN
    RAISE EXCEPTION 'O chamado não abriu. Tente de novo; se continuar, ele vai junto ao finalizar o checklist.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('demanda_id', v_demanda, 'token', v_token);
END;
$$;

REVOKE ALL ON FUNCTION public.gov_enviar_chamado(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gov_enviar_chamado(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.gov_enviar_chamado(uuid) TO authenticated;

-- Situação na Manutenção dos chamados abertos pelo checklist (aberto, em andamento,
-- concluído...). Quem enxerga o checklist enxerga a situação, mesmo sem acesso à Manutenção.
CREATE OR REPLACE FUNCTION public.gov_situacao_chamados(p_plano_ids uuid[])
RETURNS TABLE (plano_id uuid, status text, concluido_em timestamptz, motivo text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pa.id, d.status::text, d.concluido_em, d.motivo_nao_conclusao
  FROM public.gov_planos_acao pa
  JOIN public.gov_respostas r ON r.id = pa.resposta_id
  JOIN public.gov_inspecoes i ON i.id = r.inspecao_id
  JOIN public.demandas d ON d.id = pa.demanda_id
  WHERE pa.id = ANY (p_plano_ids[1:500])
    AND auth.uid() IS NOT NULL
    AND private.gov_ve_processo(i.processo_id);
$$;

REVOKE ALL ON FUNCTION public.gov_situacao_chamados(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gov_situacao_chamados(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.gov_situacao_chamados(uuid[]) TO authenticated;
