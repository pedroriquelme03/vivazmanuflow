-- Quem conclui um chamado sem responsável vira o responsável.
-- Vale para qualquer caminho de conclusão (kanban, painel do colaborador,
-- admin_concluir_demanda, aprovação do gestor). Só atribui se quem está
-- logado for da equipe (admin, líder ou colaborador) — o solicitante
-- fechando pelo link de acompanhamento não vira responsável.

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

DROP TRIGGER IF EXISTS demanda_concluir_atribui ON public.demandas;
CREATE TRIGGER demanda_concluir_atribui
  BEFORE INSERT OR UPDATE OF status ON public.demandas
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_demanda_concluir_atribui();

-- Correção dos dados antigos: chamados de TI CONCLUÍDOS sem responsável vão
-- para o Gabriel (ti.vivazcataratas@gmail.com). Abertos e cancelados ficam
-- como estão. (A primeira versão deste arquivo pegava também os abertos;
-- 20261202190000 desfaz isso no banco que já rodou a versão antiga.)
DO $$
DECLARE
  v_gabriel uuid;
BEGIN
  SELECT u.id INTO v_gabriel
  FROM public.usuarios u
  LEFT JOIN auth.users au ON au.id = u.id
  WHERE lower(COALESCE(u.email, au.email)) = 'ti.vivazcataratas@gmail.com'
  LIMIT 1;

  IF v_gabriel IS NULL THEN
    RAISE EXCEPTION 'Usuário ti.vivazcataratas@gmail.com não encontrado em usuarios';
  END IF;

  UPDATE public.demandas
  SET
    colaborador_id = v_gabriel,
    atribuido_em = COALESCE(atribuido_em, concluido_em, now())
  WHERE ambiente = 'ti'::public.ambiente_equipe
    AND colaborador_id IS NULL
    AND status = 'concluida'::public.demanda_status;
END $$;
