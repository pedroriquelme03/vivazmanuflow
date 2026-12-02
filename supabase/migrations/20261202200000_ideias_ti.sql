-- Ideias do TI: cartões para guardar ideias, planos e anotações da equipe de TI.
-- Só quem tem o ambiente TI (e não é solicitante) lê e escreve.

CREATE OR REPLACE FUNCTION private.sou_do_ti()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios u
    WHERE u.id = auth.uid()
      AND u.ativo
      AND u.role <> 'solicitante'::user_role
      AND 'ti'::public.ambiente_equipe = ANY (u.ambientes)
  );
$$;

GRANT EXECUTE ON FUNCTION private.sou_do_ti() TO authenticated;

CREATE TABLE IF NOT EXISTS public.ti_ideias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  subtitulo text,
  -- melhoria | novo | resolucao | estudo
  tipo text NOT NULL DEFAULT 'novo',
  -- ideia | analise | planejada | andamento | concluida | arquivada
  status text NOT NULL DEFAULT 'ideia',
  prioridade text NOT NULL DEFAULT 'media',
  quem_pediu text,
  setor text,
  responsavel text,
  problema text,
  proposta text,
  beneficios text,
  -- [{ "texto": "...", "ok": false }]
  informacoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- [{ "titulo": "...", "texto": "..." }]
  topicos jsonb NOT NULL DEFAULT '[]'::jsonb,
  tags text[] NOT NULL DEFAULT '{}',
  esforco text,
  custo_estimado text,
  data_inicio date,
  data_prevista date,
  fixada boolean NOT NULL DEFAULT false,
  criado_por uuid REFERENCES public.usuarios (id) ON DELETE SET NULL DEFAULT auth.uid(),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ti_ideias_titulo_chk CHECK (char_length(trim(titulo)) > 0),
  CONSTRAINT ti_ideias_tipo_chk CHECK (tipo IN ('melhoria', 'novo', 'resolucao', 'estudo')),
  CONSTRAINT ti_ideias_status_chk
    CHECK (status IN ('ideia', 'analise', 'planejada', 'andamento', 'concluida', 'arquivada')),
  CONSTRAINT ti_ideias_prioridade_chk CHECK (prioridade IN ('baixa', 'media', 'alta')),
  CONSTRAINT ti_ideias_informacoes_chk CHECK (jsonb_typeof(informacoes) = 'array'),
  CONSTRAINT ti_ideias_topicos_chk CHECK (jsonb_typeof(topicos) = 'array')
);

CREATE INDEX IF NOT EXISTS ti_ideias_status_idx ON public.ti_ideias (status);

CREATE OR REPLACE FUNCTION private.ti_ideias_tocar()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.atualizado_em := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ti_ideias_tocar ON public.ti_ideias;
CREATE TRIGGER ti_ideias_tocar
  BEFORE UPDATE ON public.ti_ideias
  FOR EACH ROW EXECUTE FUNCTION private.ti_ideias_tocar();

ALTER TABLE public.ti_ideias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ti_ideias_equipe_ti" ON public.ti_ideias;
CREATE POLICY "ti_ideias_equipe_ti"
  ON public.ti_ideias
  FOR ALL
  TO authenticated
  USING (private.sou_do_ti())
  WITH CHECK (private.sou_do_ti());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ti_ideias TO authenticated;
