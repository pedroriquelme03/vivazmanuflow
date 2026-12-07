-- Chamados para Governança e Zeladoria.
--
--   * Cada pergunta do checklist escolhe para onde vai o chamado do plano de ação
--     (Manutenção, TI, Governança ou Zeladoria): gov_perguntas.chamado_destino.
--   * O chamado fica ligado ao checklist que o abriu (demandas.gov_inspecao_id / gov_plano_id).
--   * Governança e Zeladoria têm quadro próprio dentro do Checklist: o setor que recebe é o
--     gov_setores com destino_chamado; quem cuida do setor (admin ou líder marcado nele) vê o
--     quadro e escolhe a colaboradora da equipe do setor (gov_camareiras).
--   * O tipo do chamado (ambiente) já vai certo no INSERT, para o aviso (push) ir ao quadro certo.
--
-- Precisa de 20261208120000_chamado_governanca_tipo.sql (rodado ANTES, separado).
-- Pode rodar de novo.

-- 1) Setor que recebe cada tipo de chamado ---------------------------------------------------

ALTER TABLE public.gov_setores
  ADD COLUMN IF NOT EXISTS destino_chamado public.ambiente_equipe;

ALTER TABLE public.gov_setores DROP CONSTRAINT IF EXISTS gov_setores_destino_chamado_check;
ALTER TABLE public.gov_setores
  ADD CONSTRAINT gov_setores_destino_chamado_check
  CHECK (destino_chamado IS NULL OR destino_chamado IN ('governanca', 'zeladoria'));

CREATE UNIQUE INDEX IF NOT EXISTS gov_setores_destino_unico
  ON public.gov_setores (propriedade_id, destino_chamado)
  WHERE destino_chamado IS NOT NULL;

COMMENT ON COLUMN public.gov_setores.destino_chamado IS
  'Este setor recebe os chamados de Governança ou de Zeladoria da propriedade (quadro em /governanca/chamados).';

DO $$
DECLARE
  v_vivaz uuid;
BEGIN
  SELECT id INTO v_vivaz FROM public.propriedades
  WHERE lower(btrim(nome)) = 'vivaz cataratas' LIMIT 1;

  IF v_vivaz IS NOT NULL THEN
    INSERT INTO public.gov_setores (propriedade_id, nome)
    VALUES (v_vivaz, 'Zeladoria')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

UPDATE public.gov_setores s
SET destino_chamado = 'governanca'
WHERE lower(btrim(s.nome)) IN ('governança', 'governanca')
  AND s.destino_chamado IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.gov_setores o
    WHERE o.propriedade_id = s.propriedade_id AND o.destino_chamado = 'governanca'
  );

UPDATE public.gov_setores s
SET destino_chamado = 'zeladoria'
WHERE lower(btrim(s.nome)) = 'zeladoria'
  AND s.destino_chamado IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.gov_setores o
    WHERE o.propriedade_id = s.propriedade_id AND o.destino_chamado = 'zeladoria'
  );

-- Setor que recebe o chamado: o da mesma propriedade; se ela não tiver, o primeiro ativo.
CREATE OR REPLACE FUNCTION private.gov_setor_do_destino(
  p_destino public.ambiente_equipe,
  p_propriedade_id uuid
)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id
  FROM public.gov_setores s
  WHERE s.destino_chamado = p_destino
    AND s.ativo
  ORDER BY (s.propriedade_id = p_propriedade_id) DESC, s.criado_em
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.gov_setor_do_destino(public.ambiente_equipe, uuid) FROM PUBLIC;

-- 2) Chamado: setor que recebe, colaboradora escolhida e checklist de origem -----------------

ALTER TABLE public.demandas
  ADD COLUMN IF NOT EXISTS gov_setor_destino_id uuid REFERENCES public.gov_setores(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS responsavel_equipe_id uuid REFERENCES public.gov_camareiras(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS gov_inspecao_id uuid REFERENCES public.gov_inspecoes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS gov_plano_id uuid REFERENCES public.gov_planos_acao(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.demandas.responsavel_equipe_id IS
  'Governança/Zeladoria: colaboradora da equipe do setor (sem login) escolhida pelo líder.';
COMMENT ON COLUMN public.demandas.gov_inspecao_id IS 'Checklist aplicado que abriu este chamado.';

CREATE INDEX IF NOT EXISTS demandas_gov_quadro_idx
  ON public.demandas (gov_setor_destino_id, status)
  WHERE gov_setor_destino_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS demandas_gov_inspecao_idx
  ON public.demandas (gov_inspecao_id)
  WHERE gov_inspecao_id IS NOT NULL;

-- Chamados antigos abertos pelo checklist ganham o vínculo.
UPDATE public.demandas d
SET gov_inspecao_id = r.inspecao_id,
    gov_plano_id = pa.id
FROM public.gov_planos_acao pa
JOIN public.gov_respostas r ON r.id = pa.resposta_id
WHERE pa.demanda_id = d.id
  AND d.gov_inspecao_id IS NULL;

-- 3) Destino por pergunta ------------------------------------------------------------------

ALTER TABLE public.gov_perguntas
  ADD COLUMN IF NOT EXISTS chamado_destino public.ambiente_equipe NOT NULL DEFAULT 'manutencao';

ALTER TABLE public.gov_perguntas DROP CONSTRAINT IF EXISTS gov_perguntas_chamado_destino_check;
ALTER TABLE public.gov_perguntas
  ADD CONSTRAINT gov_perguntas_chamado_destino_check
  CHECK (chamado_destino <> 'checklist');

COMMENT ON COLUMN public.gov_perguntas.chamado_destino IS
  'Para onde vai o chamado do plano de ação desta pergunta: manutencao, ti, governanca ou zeladoria.';

ALTER TABLE public.gov_planos_acao
  ADD COLUMN IF NOT EXISTS destino public.ambiente_equipe;

ALTER TABLE public.gov_planos_acao DROP CONSTRAINT IF EXISTS gov_planos_acao_destino_check;
ALTER TABLE public.gov_planos_acao
  ADD CONSTRAINT gov_planos_acao_destino_check
  CHECK (destino IS NULL OR destino <> 'checklist');

-- O plano guarda o destino da pergunta (a pergunta pode mudar ou ser apagada depois).
CREATE OR REPLACE FUNCTION private.gov_plano_destino()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.destino IS NULL THEN
    SELECT q.chamado_destino INTO NEW.destino
    FROM public.gov_respostas r
    JOIN public.gov_perguntas q ON q.id = r.pergunta_id
    WHERE r.id = NEW.resposta_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS gov_planos_acao_destino ON public.gov_planos_acao;
CREATE TRIGGER gov_planos_acao_destino
  BEFORE INSERT ON public.gov_planos_acao
  FOR EACH ROW
  EXECUTE FUNCTION private.gov_plano_destino();

UPDATE public.gov_planos_acao pa
SET destino = coalesce(
  (SELECT d.ambiente FROM public.demandas d WHERE d.id = pa.demanda_id),
  (SELECT q.chamado_destino
     FROM public.gov_respostas r
     JOIN public.gov_perguntas q ON q.id = r.pergunta_id
    WHERE r.id = pa.resposta_id),
  'manutencao'
)
WHERE pa.destino IS NULL;

-- 4) O tipo do chamado já vai certo no INSERT ----------------------------------------------
-- abrir_demanda (do schema base) não recebe o tipo. Quem abre faz
--   set_config('vivaz.ambiente_novo', '<tipo>', true)
-- antes de chamar; este gatilho (o último BEFORE INSERT, pelo nome) aplica o tipo.
-- Governança/Zeladoria: escolhe o setor que recebe e tira o responsável de login.

CREATE OR REPLACE FUNCTION private.demandas_destino_chamado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_novo text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_novo := nullif(current_setting('vivaz.ambiente_novo', true), '');
    IF v_novo IS NOT NULL AND v_novo <> 'checklist' THEN
      NEW.ambiente := v_novo::public.ambiente_equipe;
    END IF;
  ELSIF OLD.ambiente IS NOT DISTINCT FROM NEW.ambiente THEN
    RETURN NEW;
  END IF;

  IF NEW.ambiente IN ('governanca', 'zeladoria') THEN
    IF TG_OP = 'UPDATE' OR NEW.gov_setor_destino_id IS NULL THEN
      NEW.gov_setor_destino_id := private.gov_setor_do_destino(NEW.ambiente, NEW.propriedade_id);
    END IF;
    NEW.colaborador_id := NULL;
    IF TG_OP = 'INSERT' THEN
      NEW.status := 'aberta';
      NEW.atribuido_em := NULL;
    END IF;
  ELSE
    NEW.gov_setor_destino_id := NULL;
    NEW.responsavel_equipe_id := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS demandas_zz_destino_chamado ON public.demandas;
CREATE TRIGGER demandas_zz_destino_chamado
  BEFORE INSERT OR UPDATE OF ambiente ON public.demandas
  FOR EACH ROW
  EXECUTE FUNCTION private.demandas_destino_chamado();

-- Formulário de abrir chamado: agora recebe o tipo. A versão antiga (sem p_ambiente) sai.
DROP FUNCTION IF EXISTS public.abrir_demanda_com_chave(
  text, uuid, text, text, public.demanda_prioridade, jsonb
);

CREATE OR REPLACE FUNCTION public.abrir_demanda_com_chave(
  p_chave text,
  p_solicitante_id uuid,
  p_titulo text,
  p_descricao text DEFAULT NULL,
  p_prioridade public.demanda_prioridade DEFAULT 'media',
  p_anexos jsonb DEFAULT '[]'::jsonb,
  p_ambiente public.ambiente_equipe DEFAULT 'manutencao'
)
RETURNS TABLE (demanda_id uuid, token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_token text;
BEGIN
  IF p_chave IS NULL OR trim(p_chave) = '' OR length(p_chave) > 100 THEN
    RAISE EXCEPTION 'Chave de envio inválida';
  END IF;
  IF p_ambiente = 'checklist' THEN
    RAISE EXCEPTION 'Escolha para onde vai o chamado';
  END IF;

  -- Dois reenvios ao mesmo tempo com a mesma chave esperam um pelo outro.
  PERFORM pg_advisory_xact_lock(hashtext('abrir_demanda_com_chave:' || p_chave));

  SELECT d.id, d.token_acompanhamento::text
    INTO v_id, v_token
  FROM public.demandas d
  WHERE d.chave_envio = p_chave;

  IF v_id IS NULL THEN
    PERFORM set_config('vivaz.ambiente_novo', coalesce(p_ambiente, 'manutencao')::text, true);
    SELECT a.demanda_id, a.token::text
      INTO v_id, v_token
    FROM public.abrir_demanda(
      p_solicitante_id => p_solicitante_id,
      p_titulo => p_titulo,
      p_descricao => p_descricao,
      p_prioridade => p_prioridade,
      p_anexos => p_anexos
    ) a;
    PERFORM set_config('vivaz.ambiente_novo', '', true);

    UPDATE public.demandas SET chave_envio = p_chave WHERE id = v_id;
  END IF;

  demanda_id := v_id;
  token := v_token;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.abrir_demanda_com_chave(
  text, uuid, text, text, public.demanda_prioridade, jsonb, public.ambiente_equipe
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.abrir_demanda_com_chave(
  text, uuid, text, text, public.demanda_prioridade, jsonb, public.ambiente_equipe
) TO authenticated;

-- Mudar o tipo depois de aberto (reserva do formulário e do quadro): fora da Manutenção,
-- o chamado volta a ficar sem responsável.
CREATE OR REPLACE FUNCTION public.marcar_ambiente_demanda(
  p_demanda_id uuid,
  p_ambiente public.ambiente_equipe
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_ambiente = 'checklist' THEN
    RAISE EXCEPTION 'Escolha para onde vai o chamado';
  END IF;

  IF private.meu_role() NOT IN (
    'admin'::user_role,
    'lider'::user_role
  ) AND NOT EXISTS (
    SELECT 1
    FROM public.demandas
    WHERE id = p_demanda_id
      AND aberto_por = auth.uid()
      AND iniciado_em IS NULL
  ) THEN
    RAISE EXCEPTION 'Sem permissão para definir o quadro';
  END IF;

  UPDATE public.demandas
  SET
    ambiente = p_ambiente,
    colaborador_id = CASE
      WHEN p_ambiente <> 'manutencao'::public.ambiente_equipe THEN NULL
      ELSE colaborador_id
    END,
    responsavel_equipe_id = CASE
      WHEN p_ambiente IS DISTINCT FROM ambiente THEN NULL
      ELSE responsavel_equipe_id
    END,
    status = CASE
      WHEN p_ambiente <> 'manutencao'::public.ambiente_equipe THEN 'aberta'::public.demanda_status
      ELSE status
    END,
    atribuido_em = CASE
      WHEN p_ambiente <> 'manutencao'::public.ambiente_equipe THEN NULL
      ELSE atribuido_em
    END
  WHERE id = p_demanda_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chamado não encontrado';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.marcar_ambiente_demanda(uuid, public.ambiente_equipe) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.marcar_ambiente_demanda(uuid, public.ambiente_equipe)
  TO authenticated;

-- 5) Checklist abre o chamado no destino da pergunta e grava o vínculo --------------------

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

  -- Quem fez o checklist é o solicitante do chamado.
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
           pa.onde, pa.fotos, r.pergunta_texto, r.secao_nome, r.comentario, r.anexo_url,
           coalesce(pa.destino, q.chamado_destino, 'manutencao'::public.ambiente_equipe) AS destino
    FROM public.gov_planos_acao pa
    JOIN public.gov_respostas r ON r.id = pa.resposta_id
    LEFT JOIN public.gov_perguntas q ON q.id = r.pergunta_id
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

      -- O gatilho demandas_zz_destino_chamado aplica o tipo já no INSERT.
      PERFORM set_config('vivaz.ambiente_novo', v_plano.destino::text, true);
      SELECT a.demanda_id, a.token::text
        INTO v_demanda, v_token
      FROM public.abrir_demanda(
        p_solicitante_id => v_solicitante,
        p_titulo => v_titulo,
        p_descricao => v_descricao,
        p_prioridade => v_plano.prioridade::public.demanda_prioridade,
        p_anexos => v_anexos
      ) a;
      PERFORM set_config('vivaz.ambiente_novo', '', true);

      UPDATE public.demandas
      SET ambiente = v_plano.destino,
          aberto_por = coalesce(aberto_por, v_insp.inspetor_id),
          sublocal = coalesce(v_local, sublocal),
          gov_inspecao_id = p_inspecao_id,
          gov_plano_id = v_plano.id
      WHERE id = v_demanda;

      UPDATE public.gov_planos_acao
      SET demanda_id = v_demanda, chamado_token = v_token, destino = v_plano.destino
      WHERE id = v_plano.id;

      v_abertos := v_abertos + 1;
    EXCEPTION WHEN OTHERS THEN
      PERFORM set_config('vivaz.ambiente_novo', '', true);
      RAISE WARNING 'Chamado do checklist % não abriu: %', v_plano.id, SQLERRM;
    END;
  END LOOP;

  RETURN v_abertos;
END;
$$;

REVOKE ALL ON FUNCTION private.gov_abrir_chamados_inspecao(uuid, uuid) FROM PUBLIC;

-- 6) Situação dos chamados do checklist, agora com o destino --------------------------------

DROP FUNCTION IF EXISTS public.gov_situacao_chamados(uuid[]);
CREATE FUNCTION public.gov_situacao_chamados(p_plano_ids uuid[])
RETURNS TABLE (plano_id uuid, status text, concluido_em timestamptz, motivo text, destino text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pa.id, d.status::text, d.concluido_em, d.motivo_nao_conclusao, d.ambiente::text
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

-- 7) Quadro da Governança / Zeladoria -------------------------------------------------------

-- Leitura direta (e realtime) para quem cuida do setor que recebe.
DROP POLICY IF EXISTS "dem_sel_gov_quadro" ON public.demandas;
CREATE POLICY "dem_sel_gov_quadro"
  ON public.demandas
  FOR SELECT
  TO authenticated
  USING (
    gov_setor_destino_id IS NOT NULL
    AND private.gov_gerencia_setor(gov_setor_destino_id)
  );

-- Setores com quadro que a pessoa cuida.
CREATE OR REPLACE FUNCTION public.gov_quadros_chamado()
RETURNS TABLE (setor_id uuid, nome text, destino text, propriedade_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.nome, s.destino_chamado::text, s.propriedade_id
  FROM public.gov_setores s
  WHERE s.destino_chamado IS NOT NULL
    AND s.ativo
    AND auth.uid() IS NOT NULL
    AND private.gov_gerencia_setor(s.id)
  ORDER BY s.destino_chamado, s.nome;
$$;

-- Chamados do quadro: abertos e os fechados dos últimos 30 dias.
CREATE OR REPLACE FUNCTION public.gov_chamados_quadro(p_setor_id uuid)
RETURNS TABLE (
  id uuid,
  titulo text,
  descricao text,
  prioridade text,
  status text,
  criado_em timestamptz,
  atribuido_em timestamptz,
  iniciado_em timestamptz,
  concluido_em timestamptz,
  prazo_confirmado timestamptz,
  sublocal text,
  motivo text,
  token text,
  solicitante text,
  responsavel_equipe_id uuid,
  responsavel text,
  gov_inspecao_id uuid,
  checklist text,
  anexos integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.id, d.titulo, d.descricao, d.prioridade::text, d.status::text, d.criado_em,
         d.atribuido_em, d.iniciado_em, d.concluido_em, d.prazo_confirmado, d.sublocal,
         d.motivo_nao_conclusao, d.token_acompanhamento::text,
         coalesce(s.nome, u.nome), d.responsavel_equipe_id, c.nome,
         d.gov_inspecao_id, p.nome,
         (SELECT count(*)::integer FROM public.demanda_anexos an WHERE an.demanda_id = d.id)
  FROM public.demandas d
  LEFT JOIN public.solicitantes s ON s.id = d.solicitante_id
  LEFT JOIN public.usuarios u ON u.id = d.aberto_por
  LEFT JOIN public.gov_camareiras c ON c.id = d.responsavel_equipe_id
  LEFT JOIN public.gov_inspecoes i ON i.id = d.gov_inspecao_id
  LEFT JOIN public.gov_processos p ON p.id = i.processo_id
  WHERE d.gov_setor_destino_id = p_setor_id
    AND d.arquivado = false
    AND auth.uid() IS NOT NULL
    AND private.gov_gerencia_setor(p_setor_id)
    AND (
      d.status NOT IN ('concluida', 'cancelada')
      OR coalesce(d.concluido_em, d.criado_em) > now() - interval '30 days'
    )
  ORDER BY d.criado_em DESC
  LIMIT 500;
$$;

-- Fotos e histórico de um chamado do quadro.
CREATE OR REPLACE FUNCTION public.gov_chamado_detalhe(p_demanda_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_setor uuid;
BEGIN
  SELECT d.gov_setor_destino_id INTO v_setor
  FROM public.demandas d WHERE d.id = p_demanda_id;
  IF v_setor IS NULL OR auth.uid() IS NULL OR NOT private.gov_gerencia_setor(v_setor) THEN
    RAISE EXCEPTION 'Chamado não encontrado.' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'anexos', coalesce((
      SELECT jsonb_agg(jsonb_build_object('url', an.url, 'tipo', an.tipo) ORDER BY an.criado_em)
      FROM public.demanda_anexos an WHERE an.demanda_id = p_demanda_id
    ), '[]'::jsonb),
    'historico', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'criado_em', h.criado_em,
        'status', h.status_novo,
        'observacao', h.observacao,
        'quem', u.nome
      ) ORDER BY h.criado_em)
      FROM public.demanda_historico h
      LEFT JOIN public.usuarios u ON u.id = h.usuario_id
      WHERE h.demanda_id = p_demanda_id
    ), '[]'::jsonb)
  );
END;
$$;

-- Aceitar: o líder escolhe a colaboradora da equipe do setor (e o prazo, se quiser).
-- Sem colaboradora: o chamado volta para "Abertos".
CREATE OR REPLACE FUNCTION public.gov_atribuir_chamado(
  p_demanda_id uuid,
  p_equipe_id uuid,
  p_prazo timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dem public.demandas%ROWTYPE;
  v_nome text;
  v_status public.demanda_status;
BEGIN
  SELECT * INTO v_dem FROM public.demandas WHERE id = p_demanda_id FOR UPDATE;
  IF NOT FOUND OR v_dem.gov_setor_destino_id IS NULL OR auth.uid() IS NULL
     OR NOT private.gov_gerencia_setor(v_dem.gov_setor_destino_id) THEN
    RAISE EXCEPTION 'Chamado não encontrado.' USING ERRCODE = '42501';
  END IF;
  IF v_dem.status IN ('concluida', 'cancelada') THEN
    RAISE EXCEPTION 'Este chamado já foi encerrado.' USING ERRCODE = 'P0001';
  END IF;

  IF p_equipe_id IS NOT NULL THEN
    SELECT c.nome INTO v_nome
    FROM public.gov_camareiras c
    WHERE c.id = p_equipe_id
      AND c.ativo
      AND c.setor_id = v_dem.gov_setor_destino_id;
    IF v_nome IS NULL THEN
      RAISE EXCEPTION 'Escolha uma colaboradora ativa da equipe deste setor.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_status := CASE
    WHEN p_equipe_id IS NULL THEN 'aberta'
    WHEN v_dem.status = 'aberta' THEN 'atribuida'
    ELSE v_dem.status
  END;

  UPDATE public.demandas
  SET responsavel_equipe_id = p_equipe_id,
      status = v_status,
      atribuido_em = CASE WHEN p_equipe_id IS NULL THEN NULL ELSE coalesce(atribuido_em, now()) END,
      iniciado_em = CASE WHEN p_equipe_id IS NULL THEN NULL ELSE iniciado_em END,
      prazo_confirmado = coalesce(p_prazo, prazo_confirmado)
  WHERE id = p_demanda_id;

  INSERT INTO public.demanda_historico (demanda_id, status_anterior, status_novo, usuario_id, observacao)
  VALUES (
    p_demanda_id, v_dem.status, v_status, auth.uid(),
    CASE WHEN p_equipe_id IS NULL THEN 'Responsável removido' ELSE 'Atribuído a ' || v_nome END
  );
END;
$$;

-- Andamento: em andamento, concluído, cancelado (com motivo) ou reaberto.
CREATE OR REPLACE FUNCTION public.gov_mudar_status_chamado(
  p_demanda_id uuid,
  p_status public.demanda_status,
  p_observacao text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dem public.demandas%ROWTYPE;
  v_obs text := nullif(btrim(coalesce(p_observacao, '')), '');
BEGIN
  SELECT * INTO v_dem FROM public.demandas WHERE id = p_demanda_id FOR UPDATE;
  IF NOT FOUND OR v_dem.gov_setor_destino_id IS NULL OR auth.uid() IS NULL
     OR NOT private.gov_gerencia_setor(v_dem.gov_setor_destino_id) THEN
    RAISE EXCEPTION 'Chamado não encontrado.' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('aberta', 'atribuida', 'em_andamento', 'concluida', 'cancelada') THEN
    RAISE EXCEPTION 'Situação inválida.' USING ERRCODE = 'P0001';
  END IF;
  IF p_status = v_dem.status THEN
    RETURN;
  END IF;
  IF p_status IN ('atribuida', 'em_andamento') AND v_dem.responsavel_equipe_id IS NULL THEN
    RAISE EXCEPTION 'Escolha antes quem vai fazer.' USING ERRCODE = 'P0001';
  END IF;
  IF p_status = 'cancelada' AND v_obs IS NULL THEN
    RAISE EXCEPTION 'Diga o motivo do cancelamento.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.demandas
  SET status = p_status,
      iniciado_em = CASE
        WHEN p_status = 'em_andamento' THEN coalesce(iniciado_em, now())
        WHEN p_status IN ('aberta', 'atribuida') THEN NULL
        ELSE iniciado_em
      END,
      concluido_em = CASE WHEN p_status = 'concluida' THEN now() ELSE NULL END,
      motivo_nao_conclusao = CASE WHEN p_status = 'cancelada' THEN v_obs ELSE NULL END,
      responsavel_equipe_id = CASE WHEN p_status = 'aberta' THEN NULL ELSE responsavel_equipe_id END,
      atribuido_em = CASE WHEN p_status = 'aberta' THEN NULL ELSE atribuido_em END
  WHERE id = p_demanda_id;

  INSERT INTO public.demanda_historico (demanda_id, status_anterior, status_novo, usuario_id, observacao)
  VALUES (p_demanda_id, v_dem.status, p_status, auth.uid(), v_obs);
END;
$$;

-- Origem do chamado: "Aberto pelo checklist X" nas telas de detalhe (Manutenção, TI e quadros).
CREATE OR REPLACE FUNCTION public.chamado_origem_checklist(p_demanda_ids uuid[])
RETURNS TABLE (
  demanda_id uuid,
  inspecao_id uuid,
  checklist text,
  local text,
  aplicado_em timestamptz,
  pode_abrir boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.id, i.id, p.nome,
         CASE
           WHEN a.numero IS NULL THEN d.sublocal
           WHEN a.tipo = 'area' THEN a.numero
           ELSE 'UH ' || a.numero
         END,
         coalesce(i.finalizada_em, i.criado_em),
         private.gov_ve_processo(i.processo_id)
  FROM public.demandas d
  JOIN public.gov_inspecoes i ON i.id = d.gov_inspecao_id
  JOIN public.gov_processos p ON p.id = i.processo_id
  LEFT JOIN public.gov_acomodacoes a ON a.id = i.acomodacao_id
  WHERE d.id = ANY (p_demanda_ids[1:500])
    AND auth.uid() IS NOT NULL
    AND (
      private.meu_role() IN ('admin'::user_role, 'lider'::user_role)
      OR d.colaborador_id = auth.uid()
      OR d.aberto_por = auth.uid()
      OR (d.gov_setor_destino_id IS NOT NULL AND private.gov_gerencia_setor(d.gov_setor_destino_id))
    );
$$;

REVOKE ALL ON FUNCTION public.gov_quadros_chamado() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.gov_chamados_quadro(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.gov_chamado_detalhe(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.gov_atribuir_chamado(uuid, uuid, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.gov_mudar_status_chamado(uuid, public.demanda_status, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chamado_origem_checklist(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gov_quadros_chamado() TO authenticated;
GRANT EXECUTE ON FUNCTION public.gov_chamados_quadro(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gov_chamado_detalhe(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gov_atribuir_chamado(uuid, uuid, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gov_mudar_status_chamado(uuid, public.demanda_status, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chamado_origem_checklist(uuid[]) TO authenticated;

-- 8) Governança e Zeladoria fora das filas da Manutenção/TI ----------------------------------

-- Fila "Gerais" do colaborador: só Manutenção e TI.
DROP POLICY IF EXISTS "dem_sel_pool_colab" ON public.demandas;
CREATE POLICY "dem_sel_pool_colab"
  ON public.demandas
  FOR SELECT
  TO authenticated
  USING (
    status = 'aberta'
    AND colaborador_id IS NULL
    AND projeto_id IS NULL
    AND ambiente IN ('manutencao', 'ti')
    AND private.meu_role() = 'colaborador'::user_role
  );

-- pegar_demanda (colaborador pega da fila): não vale para Governança/Zeladoria.
CREATE OR REPLACE FUNCTION private.demandas_bloquear_login_gov()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.ambiente IN ('governanca', 'zeladoria') AND NEW.colaborador_id IS NOT NULL THEN
    RAISE EXCEPTION 'Chamado da Governança/Zeladoria: quem atribui é o líder do setor, no quadro do Checklist.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS demandas_bloquear_login_gov ON public.demandas;
CREATE TRIGGER demandas_bloquear_login_gov
  BEFORE UPDATE OF colaborador_id ON public.demandas
  FOR EACH ROW
  EXECUTE FUNCTION private.demandas_bloquear_login_gov();

-- Quem conclui um chamado sem responsável vira o responsável: não na Governança/Zeladoria
-- (lá o responsável é a colaboradora da equipe, sem login).
CREATE OR REPLACE FUNCTION public.trg_demanda_concluir_atribui()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NEW.status IS DISTINCT FROM 'concluida'::public.demanda_status THEN
    RETURN NEW;
  END IF;

  IF NEW.ambiente IN ('governanca', 'zeladoria') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'concluida'::public.demanda_status THEN
    RETURN NEW;
  END IF;

  IF NEW.colaborador_id IS NOT NULL OR v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.usuarios u
    WHERE u.id = v_uid
      AND u.role IN ('admin'::user_role, 'lider'::user_role, 'colaborador'::user_role)
  ) THEN
    NEW.colaborador_id := v_uid;
    NEW.atribuido_em := COALESCE(NEW.atribuido_em, now());
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
