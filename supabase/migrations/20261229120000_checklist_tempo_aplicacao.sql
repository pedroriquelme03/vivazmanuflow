-- Tempo de aplicação dos checklists no painel inicial.
--   * O início (criado_em) já é gravado pelo banco quando a pessoa abre as perguntas. O fim
--     (finalizada_em) vinha do relógio do celular, que pode estar errado: agora também é a
--     hora do banco, e a duração sai certa.
--   * gov_tempo_checklists(): tempo médio de cada checklist, só com os finalizados.
-- Não altera os checklists já finalizados. Pode rodar de novo.

CREATE OR REPLACE FUNCTION private.gov_marca_finalizacao()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.finalizada_em := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS gov_inspecoes_marca_finalizacao ON public.gov_inspecoes;
CREATE TRIGGER gov_inspecoes_marca_finalizacao
  BEFORE UPDATE OF status ON public.gov_inspecoes
  FOR EACH ROW
  WHEN (NEW.status = 'finalizada' AND OLD.status IS DISTINCT FROM 'finalizada')
  EXECUTE FUNCTION private.gov_marca_finalizacao();

-- SECURITY INVOKER: valem as regras de acesso de gov_inspecoes (admin: tudo; líder: os
-- setores dele; aplicador: só os que ele aplicou).
CREATE OR REPLACE FUNCTION public.gov_tempo_checklists()
RETURNS TABLE (
  processo_id uuid,
  checklist text,
  setor text,
  finalizadas integer,
  media_min double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT t.processo_id,
         coalesce(p.nome, 'Checklist'),
         s.nome,
         t.finalizadas,
         t.media_min
  FROM (
    SELECT i.processo_id,
           count(*)::integer AS finalizadas,
           avg(greatest(extract(epoch FROM i.finalizada_em - i.criado_em), 0) / 60)::double precision AS media_min
    FROM public.gov_inspecoes i
    WHERE i.status = 'finalizada' AND i.finalizada_em IS NOT NULL
    GROUP BY i.processo_id
  ) t
  LEFT JOIN public.gov_processos p ON p.id = t.processo_id
  LEFT JOIN public.gov_setores s ON s.id = p.setor_id
  ORDER BY t.finalizadas DESC, 2;
$$;

REVOKE ALL ON FUNCTION public.gov_tempo_checklists() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gov_tempo_checklists() TO authenticated;

NOTIFY pgrst, 'reload schema';
