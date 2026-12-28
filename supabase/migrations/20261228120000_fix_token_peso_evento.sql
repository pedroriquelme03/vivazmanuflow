-- token_acompanhamento é uuid e estas RPCs recebem text: davam
-- "operator does not exist: uuid = text" e o chamado ficava sem o peso de
-- experiência do hóspede e sem o evento. Só a comparação do token muda.

CREATE OR REPLACE FUNCTION public.aplicar_experiencia_hospede(
  p_token text,
  p_afeta boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.demandas d
  SET
    afeta_experiencia = COALESCE(p_afeta, true),
    peso = CASE
      WHEN COALESCE(p_afeta, true) THEN COALESCE(
        (SELECT peso_experiencia FROM public.peso_config WHERE id = 1),
        10
      )
      ELSE public.calcular_peso_demanda(d.prioridade, false)
    END
  WHERE d.token_acompanhamento::text = p_token
    AND d.criado_em > now() - interval '15 minutes';

  IF NOT EXISTS (
    SELECT 1 FROM public.demandas
    WHERE token_acompanhamento::text = p_token
      AND criado_em > now() - interval '15 minutes'
  ) THEN
    RAISE EXCEPTION 'Demanda não encontrada ou expirada para ajuste de peso';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.vincular_evento_demanda(
  p_token text,
  p_evento_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dem public.demandas%ROWTYPE;
  v_ev public.eventos%ROWTYPE;
BEGIN
  SELECT * INTO v_dem
  FROM public.demandas
  WHERE token_acompanhamento::text = p_token
    AND criado_em > now() - interval '15 minutes'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Demanda não encontrada ou expirada';
  END IF;

  SELECT * INTO v_ev
  FROM public.eventos
  WHERE id = p_evento_id AND ativo = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Evento inválido ou inativo';
  END IF;

  IF v_ev.propriedade_id IS NOT NULL
     AND v_ev.propriedade_id <> v_dem.propriedade_id THEN
    RAISE EXCEPTION 'Evento não pertence a este local';
  END IF;

  UPDATE public.demandas
  SET evento_id = p_evento_id
  WHERE id = v_dem.id;
END;
$$;
