-- Logs de uso ocupando menos espaço: em vez de 1 ano, o banco guarda
--   * telas abertas: 60 dias
--   * ações, entradas/saídas e acessos: 90 dias
-- (Rodar depois de 20261204120000_logs_atividade.sql.)

CREATE OR REPLACE FUNCTION public.sessao_sinal(
  p_sessao uuid DEFAULT NULL,
  p_pagina text DEFAULT NULL,
  p_dispositivo text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_nome text;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  IF p_sessao IS NOT NULL THEN
    UPDATE public.sessoes_uso
       SET ultimo_sinal = now(),
           pagina_atual = coalesce(left(p_pagina, 200), pagina_atual)
     WHERE id = p_sessao
       AND usuario_id = v_uid
       AND fim IS NULL
       AND ultimo_sinal > now() - interval '10 minutes'
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      RETURN v_id;
    END IF;
  END IF;

  SELECT u.nome INTO v_nome FROM public.usuarios u WHERE u.id = v_uid AND u.ativo;
  IF v_nome IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.sessoes_uso (usuario_id, usuario_nome, dispositivo, pagina_atual)
  VALUES (v_uid, v_nome, left(p_dispositivo, 60), left(p_pagina, 200))
  RETURNING id INTO v_id;

  PERFORM private.log_escrever(
    'acesso',
    'Entrou no sistema' || coalesce(' (' || left(p_dispositivo, 60) || ')', ''),
    p_pagina,
    v_id
  );

  -- Faxina: telas abertas por 60 dias; o resto por 90 dias.
  DELETE FROM public.atividade_log
   WHERE (tipo = 'pagina' AND criado_em < now() - interval '60 days')
      OR criado_em < now() - interval '90 days';
  DELETE FROM public.sessoes_uso WHERE inicio < now() - interval '90 days';

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.sessao_sinal(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sessao_sinal(uuid, text, text) TO authenticated;

-- Já limpa o que passou do prazo.
DELETE FROM public.atividade_log
 WHERE (tipo = 'pagina' AND criado_em < now() - interval '60 days')
    OR criado_em < now() - interval '90 days';
DELETE FROM public.sessoes_uso WHERE inicio < now() - interval '90 days';
