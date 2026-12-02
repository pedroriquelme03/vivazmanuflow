-- Desfaz parte da correção de 20261202180000: ela passou para o Gabriel
-- também os chamados de TI que ainda estavam ABERTOS (e mudou para
-- "atribuida"). A ideia era só os já concluídos. Aqui eles voltam a ficar
-- abertos e sem responsável.
--
-- Como achar exatamente os que a correção mexeu: todos receberam o mesmo
-- atribuido_em (o now() daquela execução, idêntico até o microssegundo).
-- Nenhuma atribuição normal repete o mesmo instante em vários chamados.
-- Só mexe nos que continuam "atribuida" (se alguém já começou um, fica).
--
-- Para conferir antes (mostra quantos chamados há em cada instante repetido):
--   SELECT d.atribuido_em, d.status, count(*)
--   FROM public.demandas d
--   JOIN public.usuarios u ON u.id = d.colaborador_id
--   WHERE d.ambiente = 'ti' AND d.concluido_em IS NULL
--     AND lower(u.email) = 'ti.vivazcataratas@gmail.com'
--   GROUP BY 1, 2 HAVING count(*) > 1;

DO $$
DECLARE
  v_gabriel uuid;
  v_qtd integer;
BEGIN
  SELECT u.id INTO v_gabriel
  FROM public.usuarios u
  LEFT JOIN auth.users au ON au.id = u.id
  WHERE lower(COALESCE(u.email, au.email)) = 'ti.vivazcataratas@gmail.com'
  LIMIT 1;

  IF v_gabriel IS NULL THEN
    RAISE EXCEPTION 'Usuário ti.vivazcataratas@gmail.com não encontrado em usuarios';
  END IF;

  WITH lote AS (
    SELECT d.atribuido_em
    FROM public.demandas d
    WHERE d.ambiente = 'ti'::public.ambiente_equipe
      AND d.colaborador_id = v_gabriel
      AND d.concluido_em IS NULL
      AND d.atribuido_em IS NOT NULL
    GROUP BY d.atribuido_em
    HAVING count(*) > 1
  )
  UPDATE public.demandas d
  SET
    colaborador_id = NULL,
    atribuido_em = NULL,
    status = 'aberta'::public.demanda_status
  FROM lote
  WHERE d.atribuido_em = lote.atribuido_em
    AND d.ambiente = 'ti'::public.ambiente_equipe
    AND d.colaborador_id = v_gabriel
    AND d.concluido_em IS NULL
    AND d.status = 'atribuida'::public.demanda_status;

  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  RAISE NOTICE 'Chamados devolvidos para aberta: %', v_qtd;
END $$;
