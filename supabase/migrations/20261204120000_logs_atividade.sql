-- Logs de uso do sistema (só o admin vê, em Admin → Logs).
--
--  * sessoes_uso: cada vez que alguém está com o sistema aberto. O navegador
--    manda um "sinal" a cada minuto enquanto a tela está visível; se passar
--    mais de 10 minutos sem sinal, a próxima abertura conta como um novo acesso.
--    Tempo no sistema = ultimo_sinal - inicio.
--  * atividade_log: histórico de ações (data, pessoa, ação). Vem de três lugares:
--      - login/logout (actions do Next),
--      - telas abertas (navegador),
--      - gatilhos nas tabelas principais (abrir/mudar chamado, checklist,
--        cadastros...), que escrevem a ação em português.
--
-- Ninguém escreve direto nas tabelas: só pelas funções abaixo (SECURITY DEFINER),
-- que sempre usam o usuário logado (auth.uid()). Ações feitas pelo próprio
-- sistema (cron, webhook do Sentry) não têm pessoa e não entram no log.

CREATE TABLE IF NOT EXISTS public.sessoes_uso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES public.usuarios (id) ON DELETE CASCADE,
  usuario_nome text NOT NULL,
  inicio timestamptz NOT NULL DEFAULT now(),
  ultimo_sinal timestamptz NOT NULL DEFAULT now(),
  fim timestamptz,
  dispositivo text,
  pagina_atual text
);

CREATE INDEX IF NOT EXISTS sessoes_uso_inicio_idx ON public.sessoes_uso (inicio DESC);
CREATE INDEX IF NOT EXISTS sessoes_uso_usuario_idx ON public.sessoes_uso (usuario_id, inicio DESC);

CREATE TABLE IF NOT EXISTS public.atividade_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid REFERENCES public.usuarios (id) ON DELETE SET NULL,
  -- Guarda o nome da hora: se a pessoa for apagada, o histórico continua legível.
  usuario_nome text NOT NULL,
  -- acesso | login | logout | pagina | acao
  tipo text NOT NULL,
  acao text NOT NULL,
  pagina text,
  sessao_id uuid REFERENCES public.sessoes_uso (id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT atividade_log_tipo_chk CHECK (tipo IN ('acesso', 'login', 'logout', 'pagina', 'acao'))
);

CREATE INDEX IF NOT EXISTS atividade_log_criado_idx ON public.atividade_log (criado_em DESC);
CREATE INDEX IF NOT EXISTS atividade_log_usuario_idx ON public.atividade_log (usuario_id, criado_em DESC);

ALTER TABLE public.sessoes_uso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atividade_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sessoes_uso_admin_le" ON public.sessoes_uso;
CREATE POLICY "sessoes_uso_admin_le"
  ON public.sessoes_uso FOR SELECT TO authenticated
  USING (private.meu_role() = 'admin'::user_role);

DROP POLICY IF EXISTS "atividade_log_admin_le" ON public.atividade_log;
CREATE POLICY "atividade_log_admin_le"
  ON public.atividade_log FOR SELECT TO authenticated
  USING (private.meu_role() = 'admin'::user_role);

REVOKE ALL ON public.sessoes_uso FROM anon, authenticated;
REVOKE ALL ON public.atividade_log FROM anon, authenticated;
GRANT SELECT ON public.sessoes_uso TO authenticated;
GRANT SELECT ON public.atividade_log TO authenticated;

-- ---------------------------------------------------------------------------
-- Escrita interna (usada pelas funções e gatilhos)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.log_escrever(
  p_tipo text,
  p_acao text,
  p_pagina text DEFAULT NULL,
  p_sessao uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_nome text;
BEGIN
  IF v_uid IS NULL OR nullif(trim(p_acao), '') IS NULL THEN
    RETURN;
  END IF;
  SELECT u.nome INTO v_nome FROM public.usuarios u WHERE u.id = v_uid;
  IF v_nome IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO public.atividade_log (usuario_id, usuario_nome, tipo, acao, pagina, sessao_id)
  VALUES (v_uid, v_nome, p_tipo, left(trim(p_acao), 300), left(p_pagina, 200), p_sessao);
EXCEPTION WHEN OTHERS THEN
  -- O log nunca pode atrapalhar o que a pessoa estava fazendo.
  RETURN;
END;
$$;

-- ---------------------------------------------------------------------------
-- Funções chamadas pelo app
-- ---------------------------------------------------------------------------

-- Login, logout e telas abertas.
CREATE OR REPLACE FUNCTION public.registrar_atividade(
  p_tipo text,
  p_acao text,
  p_pagina text DEFAULT NULL,
  p_sessao uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_tipo NOT IN ('login', 'logout', 'pagina') THEN
    RETURN;
  END IF;
  PERFORM private.log_escrever(
    p_tipo,
    p_acao,
    p_pagina,
    (SELECT s.id FROM public.sessoes_uso s WHERE s.id = p_sessao AND s.usuario_id = auth.uid())
  );
END;
$$;

-- Sinal de "ainda estou aqui". Devolve o id do acesso (novo ou o mesmo).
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

  -- Faxina: guarda só o último ano.
  DELETE FROM public.atividade_log WHERE criado_em < now() - interval '365 days';
  DELETE FROM public.sessoes_uso WHERE inicio < now() - interval '365 days';

  RETURN v_id;
END;
$$;

-- Fecha o acesso (no logout).
CREATE OR REPLACE FUNCTION public.sessao_encerrar(p_sessao uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.sessoes_uso
     SET fim = now(), ultimo_sinal = now()
   WHERE id = p_sessao AND usuario_id = auth.uid() AND fim IS NULL;
$$;

REVOKE ALL ON FUNCTION public.registrar_atividade(text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sessao_sinal(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sessao_encerrar(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.log_escrever(text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_atividade(text, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sessao_sinal(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sessao_encerrar(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Gatilhos: ações nas tabelas principais viram frases no histórico
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.log_status_demanda(s public.demanda_status)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE s
    WHEN 'aberta' THEN 'Aberto'
    WHEN 'atribuida' THEN 'Atribuído'
    WHEN 'em_andamento' THEN 'Em andamento'
    WHEN 'aguardando_validacao' THEN 'Aguardando validação'
    WHEN 'concluida' THEN 'Concluído'
    WHEN 'cancelada' THEN 'Cancelado'
    ELSE s::text
  END;
$$;

CREATE OR REPLACE FUNCTION private.log_demandas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_titulo text;
  v_colab text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN
    PERFORM private.log_escrever('acao', format('Apagou o chamado "%s"', OLD.titulo));
    RETURN NULL;
  END IF;

  v_titulo := format('"%s"', NEW.titulo);

  IF TG_OP = 'INSERT' THEN
    PERFORM private.log_escrever('acao', format('Abriu o chamado %s', v_titulo));
    RETURN NULL;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM private.log_escrever(
      'acao',
      format(
        'Mudou o chamado %s de %s para %s',
        v_titulo,
        private.log_status_demanda(OLD.status),
        private.log_status_demanda(NEW.status)
      )
    );
  ELSIF NEW.colaborador_id IS DISTINCT FROM OLD.colaborador_id THEN
    IF NEW.colaborador_id IS NULL THEN
      PERFORM private.log_escrever('acao', format('Tirou o responsável do chamado %s', v_titulo));
    ELSE
      SELECT u.nome INTO v_colab FROM public.usuarios u WHERE u.id = NEW.colaborador_id;
      PERFORM private.log_escrever(
        'acao',
        format('Passou o chamado %s para %s', v_titulo, coalesce(v_colab, 'outra pessoa'))
      );
    END IF;
  ELSIF NEW.arquivado IS DISTINCT FROM OLD.arquivado THEN
    PERFORM private.log_escrever(
      'acao',
      format('%s o chamado %s', CASE WHEN NEW.arquivado THEN 'Arquivou' ELSE 'Desarquivou' END, v_titulo)
    );
  ELSIF NEW.prioridade IS DISTINCT FROM OLD.prioridade THEN
    PERFORM private.log_escrever(
      'acao',
      format('Mudou a prioridade do chamado %s para %s', v_titulo, NEW.prioridade::text)
    );
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Nunca bloqueia a ação por causa do log.
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS log_demandas ON public.demandas;
CREATE TRIGGER log_demandas
  AFTER INSERT OR UPDATE OR DELETE ON public.demandas
  FOR EACH ROW EXECUTE FUNCTION private.log_demandas();

CREATE OR REPLACE FUNCTION private.log_demanda_mensagens()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_titulo text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT d.titulo INTO v_titulo FROM public.demandas d WHERE d.id = NEW.demanda_id;
  PERFORM private.log_escrever(
    'acao',
    format('Mandou mensagem no chamado "%s"', coalesce(v_titulo, '?'))
  );
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Nunca bloqueia a ação por causa do log.
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS log_demanda_mensagens ON public.demanda_mensagens;
CREATE TRIGGER log_demanda_mensagens
  AFTER INSERT ON public.demanda_mensagens
  FOR EACH ROW EXECUTE FUNCTION private.log_demanda_mensagens();

CREATE OR REPLACE FUNCTION private.log_gov_inspecoes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nome text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT p.nome INTO v_nome FROM public.gov_processos p WHERE p.id = NEW.processo_id;
  v_nome := format('"%s"', coalesce(v_nome, 'checklist'))
    || coalesce(' — ' || nullif(trim(NEW.identificacao), ''), '');

  IF TG_OP = 'INSERT' THEN
    PERFORM private.log_escrever('acao', 'Começou o checklist ' || v_nome);
  ELSIF NEW.finalizada_em IS NOT NULL AND OLD.finalizada_em IS NULL THEN
    PERFORM private.log_escrever('acao', 'Finalizou o checklist ' || v_nome);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Nunca bloqueia a ação por causa do log.
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS log_gov_inspecoes ON public.gov_inspecoes;
CREATE TRIGGER log_gov_inspecoes
  AFTER INSERT OR UPDATE ON public.gov_inspecoes
  FOR EACH ROW EXECUTE FUNCTION private.log_gov_inspecoes();

CREATE OR REPLACE FUNCTION private.log_usuarios()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM private.log_escrever('acao', format('Cadastrou o usuário %s (%s)', NEW.nome, NEW.role::text));
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM private.log_escrever('acao', format('Apagou o usuário %s', OLD.nome));
  ELSIF NEW.ativo IS DISTINCT FROM OLD.ativo THEN
    PERFORM private.log_escrever(
      'acao',
      format('%s o usuário %s', CASE WHEN NEW.ativo THEN 'Reativou' ELSE 'Desativou' END, NEW.nome)
    );
  ELSIF NEW.role IS DISTINCT FROM OLD.role THEN
    PERFORM private.log_escrever(
      'acao',
      format('Mudou o perfil de %s de %s para %s', NEW.nome, OLD.role::text, NEW.role::text)
    );
  ELSIF NEW.nome IS DISTINCT FROM OLD.nome
     OR NEW.ambientes IS DISTINCT FROM OLD.ambientes
     OR NEW.email IS DISTINCT FROM OLD.email THEN
    PERFORM private.log_escrever('acao', format('Editou o cadastro de %s', NEW.nome));
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Nunca bloqueia a ação por causa do log.
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS log_usuarios ON public.usuarios;
CREATE TRIGGER log_usuarios
  AFTER INSERT OR UPDATE OR DELETE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION private.log_usuarios();

CREATE OR REPLACE FUNCTION private.log_equipamento_manutencoes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nome text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT e.nome INTO v_nome FROM public.equipamentos e WHERE e.id = NEW.equipamento_id;
  PERFORM private.log_escrever(
    'acao',
    format('Registrou manutenção no equipamento "%s"', coalesce(v_nome, '?'))
  );
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Nunca bloqueia a ação por causa do log.
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS log_equipamento_manutencoes ON public.equipamento_manutencoes;
CREATE TRIGGER log_equipamento_manutencoes
  AFTER INSERT ON public.equipamento_manutencoes
  FOR EACH ROW EXECUTE FUNCTION private.log_equipamento_manutencoes();

CREATE OR REPLACE FUNCTION private.log_criacoes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rotulo text := TG_ARGV[0];
  v_nome text := to_jsonb(NEW) ->> TG_ARGV[1];
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM private.log_escrever('acao', format('Criou %s "%s"', v_rotulo, coalesce(v_nome, '?')));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Nunca bloqueia a ação por causa do log.
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS log_projetos ON public.projetos;
CREATE TRIGGER log_projetos
  AFTER INSERT ON public.projetos
  FOR EACH ROW EXECUTE FUNCTION private.log_criacoes('o projeto', 'nome');

DROP TRIGGER IF EXISTS log_eventos ON public.eventos;
CREATE TRIGGER log_eventos
  AFTER INSERT ON public.eventos
  FOR EACH ROW EXECUTE FUNCTION private.log_criacoes('o evento', 'nome');

DROP TRIGGER IF EXISTS log_ti_ideias ON public.ti_ideias;
CREATE TRIGGER log_ti_ideias
  AFTER INSERT ON public.ti_ideias
  FOR EACH ROW EXECUTE FUNCTION private.log_criacoes('a ideia', 'titulo');

DROP TRIGGER IF EXISTS log_equipamentos ON public.equipamentos;
CREATE TRIGGER log_equipamentos
  AFTER INSERT ON public.equipamentos
  FOR EACH ROW EXECUTE FUNCTION private.log_criacoes('o equipamento', 'nome');
