-- Métricas: filtro por tipo (rotina x projeto) e por projeto,
-- mais números separados (rotina x projetos, por projeto, por status,
-- tempo até alguém pegar, atrasadas, volume por dia, idade das abertas
-- e tempo de cada etapa). Pode rodar de novo: substitui a versão anterior.
-- Os parâmetros de evento continuam na assinatura só para não quebrar
-- quem ainda chama com eles; a tela não usa mais.

DROP FUNCTION IF EXISTS public.metricas(
  timestamptz, timestamptz, uuid, uuid, uuid, uuid,
  public.demanda_prioridade, uuid, boolean,
  public.demanda_status, boolean,
  public.ambiente_equipe
);

CREATE OR REPLACE FUNCTION public.metricas(
  p_inicio timestamptz,
  p_fim timestamptz,
  p_colaborador_id uuid DEFAULT NULL,
  p_setor_id uuid DEFAULT NULL,
  p_propriedade_id uuid DEFAULT NULL,
  p_local_id uuid DEFAULT NULL,
  p_prioridade public.demanda_prioridade DEFAULT NULL,
  p_evento_id uuid DEFAULT NULL,
  p_somente_eventos boolean DEFAULT NULL,
  p_status public.demanda_status DEFAULT NULL,
  p_arquivado boolean DEFAULT NULL,
  p_ambiente public.ambiente_equipe DEFAULT NULL,
  p_tipo text DEFAULT NULL,
  p_projeto_id uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  IF p_tipo IS NOT NULL AND p_tipo NOT IN ('rotina', 'projeto') THEN
    RAISE EXCEPTION 'Tipo inválido: use rotina ou projeto';
  END IF;

  WITH base AS (
    SELECT
      d.*,
      l.nome AS local_nome,
      s.nome AS setor_nome,
      u.nome AS colaborador_nome,
      sol.setor_id AS solicitante_setor_id,
      sis.nome AS sistema_nome,
      pr.nome AS projeto_nome
    FROM public.demandas d
    LEFT JOIN public.sistemas sis ON sis.id = d.sistema_id
    LEFT JOIN public.locais l ON l.id = d.local_id
    LEFT JOIN public.solicitantes sol ON sol.id = d.solicitante_id
    LEFT JOIN public.setores s ON s.id = COALESCE(l.setor_id, sol.setor_id)
    LEFT JOIN public.usuarios u ON u.id = d.colaborador_id
    LEFT JOIN public.projetos pr ON pr.id = d.projeto_id
    WHERE d.criado_em >= p_inicio
      AND d.criado_em < p_fim
      AND (p_colaborador_id IS NULL OR d.colaborador_id = p_colaborador_id)
      AND (p_propriedade_id IS NULL OR d.propriedade_id = p_propriedade_id)
      AND (p_local_id IS NULL OR d.local_id = p_local_id)
      AND (p_prioridade IS NULL OR d.prioridade = p_prioridade)
      AND (p_evento_id IS NULL OR d.evento_id = p_evento_id)
      AND (
        p_somente_eventos IS NULL
        OR (p_somente_eventos = true AND d.evento_id IS NOT NULL)
        OR (p_somente_eventos = false AND d.evento_id IS NULL)
      )
      AND (
        p_tipo IS NULL
        OR (p_tipo = 'projeto' AND d.projeto_id IS NOT NULL)
        OR (p_tipo = 'rotina' AND d.projeto_id IS NULL)
      )
      AND (p_projeto_id IS NULL OR d.projeto_id = p_projeto_id)
      AND (
        p_setor_id IS NULL
        OR COALESCE(l.setor_id, sol.setor_id) = p_setor_id
      )
      AND (p_status IS NULL OR d.status = p_status)
      AND (
        p_arquivado IS NULL
        OR COALESCE(d.arquivado, false) = p_arquivado
      )
      AND (p_ambiente IS NULL OR d.ambiente = p_ambiente)
  ),
  kpis AS (
    SELECT
      COUNT(*)::int AS total_criadas,
      COUNT(*) FILTER (WHERE status = 'concluida')::int AS concluidas,
      COUNT(*) FILTER (
        WHERE status IN ('aberta', 'atribuida', 'em_andamento', 'aguardando_validacao')
      )::int AS abertas_agora,
      COUNT(*) FILTER (WHERE status = 'cancelada')::int AS canceladas,
      COUNT(*) FILTER (
        WHERE status IN ('atribuida', 'em_andamento', 'aguardando_validacao')
          AND prazo_confirmado IS NOT NULL
          AND prazo_confirmado < now()
      )::int AS atrasadas_agora,
      ROUND(
        AVG(
          EXTRACT(EPOCH FROM (concluido_em - COALESCE(iniciado_em, atribuido_em))) / 60.0
        ) FILTER (
          WHERE status = 'concluida'
            AND concluido_em IS NOT NULL
            AND COALESCE(iniciado_em, atribuido_em) IS NOT NULL
        )
      )::int AS tempo_medio_min,
      ROUND(
        AVG(EXTRACT(EPOCH FROM (atribuido_em - criado_em)) / 60.0)
          FILTER (WHERE atribuido_em IS NOT NULL AND atribuido_em >= criado_em)
      )::int AS tempo_ate_atribuir_min,
      COUNT(*) FILTER (
        WHERE status = 'concluida'
          AND prazo_confirmado IS NOT NULL
          AND concluido_em IS NOT NULL
      )::int AS sla_total,
      COUNT(*) FILTER (
        WHERE status = 'concluida'
          AND prazo_confirmado IS NOT NULL
          AND concluido_em IS NOT NULL
          AND concluido_em <= prazo_confirmado
      )::int AS sla_cumprido
    FROM base
  ),
  por_tipo AS (
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.ordem), '[]'::json) AS j
    FROM (
      SELECT
        CASE WHEN projeto_id IS NULL THEN 'rotina' ELSE 'projeto' END AS tipo,
        CASE WHEN projeto_id IS NULL THEN 1 ELSE 2 END AS ordem,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'concluida')::int AS concluidas,
        COUNT(*) FILTER (
          WHERE status IN ('aberta', 'atribuida', 'em_andamento', 'aguardando_validacao')
        )::int AS abertas,
        COUNT(*) FILTER (WHERE status = 'cancelada')::int AS canceladas,
        ROUND(
          AVG(
            EXTRACT(EPOCH FROM (concluido_em - COALESCE(iniciado_em, atribuido_em))) / 60.0
          ) FILTER (
            WHERE status = 'concluida'
              AND concluido_em IS NOT NULL
              AND COALESCE(iniciado_em, atribuido_em) IS NOT NULL
          )
        )::int AS tempo_medio_min,
        COUNT(*) FILTER (
          WHERE status = 'concluida'
            AND prazo_confirmado IS NOT NULL
            AND concluido_em IS NOT NULL
        )::int AS sla_total,
        COUNT(*) FILTER (
          WHERE status = 'concluida'
            AND prazo_confirmado IS NOT NULL
            AND concluido_em IS NOT NULL
            AND concluido_em <= prazo_confirmado
        )::int AS sla_cumprido
      FROM base
      GROUP BY 1, 2
    ) t
  ),
  por_projeto AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        COALESCE(projeto_nome, 'Projeto removido') AS projeto,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'concluida')::int AS concluidas,
        COUNT(*) FILTER (
          WHERE status IN ('aberta', 'atribuida', 'em_andamento', 'aguardando_validacao')
        )::int AS abertas,
        ROUND(
          AVG(
            EXTRACT(EPOCH FROM (concluido_em - COALESCE(iniciado_em, atribuido_em))) / 60.0
          ) FILTER (
            WHERE status = 'concluida'
              AND concluido_em IS NOT NULL
              AND COALESCE(iniciado_em, atribuido_em) IS NOT NULL
          )
        )::int AS tempo_medio_min,
        CASE
          WHEN COUNT(*) FILTER (
            WHERE status = 'concluida' AND prazo_confirmado IS NOT NULL AND concluido_em IS NOT NULL
          ) = 0 THEN NULL
          ELSE ROUND(
            100.0 * COUNT(*) FILTER (
              WHERE status = 'concluida'
                AND prazo_confirmado IS NOT NULL
                AND concluido_em IS NOT NULL
                AND concluido_em <= prazo_confirmado
            )
            / COUNT(*) FILTER (
              WHERE status = 'concluida' AND prazo_confirmado IS NOT NULL AND concluido_em IS NOT NULL
            )
          )::int
        END AS pct_prazo
      FROM base
      WHERE projeto_id IS NOT NULL
      GROUP BY projeto_id, projeto_nome
      ORDER BY total DESC, projeto
      LIMIT 30
    ) t
  ),
  por_status AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        CASE WHEN COALESCE(arquivado, false) THEN 'arquivado' ELSE status::text END AS status,
        COUNT(*)::int AS total
      FROM base
      GROUP BY 1
      ORDER BY total DESC
    ) t
  ),
  por_dia AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        to_char((criado_em AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS dia,
        COUNT(*)::int AS criadas,
        COUNT(*) FILTER (WHERE status = 'concluida')::int AS concluidas
      FROM base
      GROUP BY 1
      ORDER BY 1
    ) t
  ),
  idade_abertas AS (
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.ordem), '[]'::json) AS j
    FROM (
      SELECT faixa, ordem, COUNT(*)::int AS total
      FROM (
        SELECT
          CASE
            WHEN now() - criado_em < interval '1 day' THEN 'Menos de 1 dia'
            WHEN now() - criado_em < interval '3 days' THEN '1 a 3 dias'
            WHEN now() - criado_em < interval '7 days' THEN '3 a 7 dias'
            WHEN now() - criado_em < interval '30 days' THEN '7 a 30 dias'
            ELSE 'Mais de 30 dias'
          END AS faixa,
          CASE
            WHEN now() - criado_em < interval '1 day' THEN 1
            WHEN now() - criado_em < interval '3 days' THEN 2
            WHEN now() - criado_em < interval '7 days' THEN 3
            WHEN now() - criado_em < interval '30 days' THEN 4
            ELSE 5
          END AS ordem
        FROM base
        WHERE status IN ('aberta', 'atribuida', 'em_andamento', 'aguardando_validacao')
          AND COALESCE(arquivado, false) = false
      ) f
      GROUP BY faixa, ordem
    ) t
  ),
  etapas AS (
    SELECT
      ROUND(
        AVG(EXTRACT(EPOCH FROM (atribuido_em - criado_em)) / 60.0)
          FILTER (WHERE atribuido_em IS NOT NULL AND atribuido_em >= criado_em)
      )::int AS ate_pegar_min,
      ROUND(
        AVG(EXTRACT(EPOCH FROM (iniciado_em - atribuido_em)) / 60.0)
          FILTER (
            WHERE iniciado_em IS NOT NULL
              AND atribuido_em IS NOT NULL
              AND iniciado_em >= atribuido_em
          )
      )::int AS ate_comecar_min,
      ROUND(
        AVG(EXTRACT(EPOCH FROM (concluido_em - COALESCE(iniciado_em, atribuido_em))) / 60.0)
          FILTER (
            WHERE status = 'concluida'
              AND concluido_em IS NOT NULL
              AND COALESCE(iniciado_em, atribuido_em) IS NOT NULL
          )
      )::int AS execucao_min,
      ROUND(
        AVG(EXTRACT(EPOCH FROM (concluido_em - criado_em)) / 60.0)
          FILTER (WHERE status = 'concluida' AND concluido_em IS NOT NULL)
      )::int AS total_min
    FROM base
  ),
  por_prio AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        prioridade::text AS prioridade,
        COUNT(*)::int AS total,
        ROUND(
          AVG(
            EXTRACT(EPOCH FROM (concluido_em - COALESCE(iniciado_em, atribuido_em))) / 60.0
          ) FILTER (
            WHERE status = 'concluida'
              AND concluido_em IS NOT NULL
              AND COALESCE(iniciado_em, atribuido_em) IS NOT NULL
          )
        )::int AS tempo_medio_min
      FROM base
      GROUP BY prioridade
      ORDER BY
        CASE prioridade
          WHEN 'alta' THEN 1
          WHEN 'media' THEN 2
          ELSE 3
        END
    ) t
  ),
  por_setor AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT COALESCE(setor_nome, 'Sem setor') AS setor, COUNT(*)::int AS total
      FROM base
      GROUP BY COALESCE(setor_nome, 'Sem setor')
      ORDER BY total DESC
      LIMIT 12
    ) t
  ),
  por_local AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT COALESCE(local_nome, 'Sem local') AS local, COUNT(*)::int AS total
      FROM base
      GROUP BY COALESCE(local_nome, 'Sem local')
      ORDER BY total DESC
      LIMIT 8
    ) t
  ),
  por_sublocal AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        COALESCE(
          NULLIF(MIN(trim(sublocal)), ''),
          'Sem local informado'
        ) AS local,
        COUNT(*)::int AS total
      FROM base
      WHERE sistema_id IS NULL
      GROUP BY COALESCE(NULLIF(lower(trim(sublocal)), ''), '')
      ORDER BY total DESC
      LIMIT 12
    ) t
  ),
  por_sistema AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        COALESCE(sistema_nome, 'Sistema removido') AS sistema,
        COUNT(*)::int AS total
      FROM base
      WHERE sistema_id IS NOT NULL
        AND sentry_issue_id IS NULL
      GROUP BY sistema_id, sistema_nome
      ORDER BY total DESC, sistema
      LIMIT 12
    ) t
  ),
  erros_sentry AS (
    SELECT
      COUNT(*)::int AS chamados,
      COALESCE(
        SUM(GREATEST(COALESCE(sentry_ocorrencias, 1), 1)),
        0
      )::int AS ocorrencias
    FROM base
    WHERE sentry_issue_id IS NOT NULL
  ),
  por_erro_sentry AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        COALESCE(sistema_nome, 'Sistema sem cadastro') AS sistema,
        COUNT(*)::int AS chamados,
        COALESCE(
          SUM(GREATEST(COALESCE(sentry_ocorrencias, 1), 1)),
          0
        )::int AS ocorrencias
      FROM base
      WHERE sentry_issue_id IS NOT NULL
      GROUP BY sistema_id, sistema_nome
      ORDER BY ocorrencias DESC, chamados DESC, sistema
    ) t
  ),
  ranking AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        COALESCE(colaborador_nome, 'Sem responsável') AS nome,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE projeto_id IS NULL)::int AS rotina,
        COUNT(*) FILTER (WHERE projeto_id IS NOT NULL)::int AS projetos,
        ROUND(
          AVG(
            EXTRACT(EPOCH FROM (concluido_em - COALESCE(iniciado_em, atribuido_em))) / 60.0
          ) FILTER (
            WHERE concluido_em IS NOT NULL
              AND COALESCE(iniciado_em, atribuido_em) IS NOT NULL
          )
        )::int AS tempo_medio_min,
        CASE
          WHEN COUNT(*) FILTER (WHERE prazo_confirmado IS NOT NULL AND concluido_em IS NOT NULL) = 0
            THEN NULL
          ELSE ROUND(
            100.0 * COUNT(*) FILTER (
              WHERE prazo_confirmado IS NOT NULL
                AND concluido_em IS NOT NULL
                AND concluido_em <= prazo_confirmado
            )
            / COUNT(*) FILTER (WHERE prazo_confirmado IS NOT NULL AND concluido_em IS NOT NULL)
          )::int
        END AS pct_prazo
      FROM base
      WHERE status = 'concluida' AND colaborador_id IS NOT NULL
      GROUP BY colaborador_id, colaborador_nome
      ORDER BY total DESC, nome
      LIMIT 20
    ) t
  ),
  por_hora AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        EXTRACT(HOUR FROM criado_em AT TIME ZONE 'America/Sao_Paulo')::int AS hora,
        COUNT(*)::int AS total
      FROM base
      GROUP BY 1
      ORDER BY 1
    ) t
  ),
  por_dow AS (
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) AS j
    FROM (
      SELECT
        EXTRACT(DOW FROM criado_em AT TIME ZONE 'America/Sao_Paulo')::int AS dow,
        COUNT(*)::int AS total
      FROM base
      GROUP BY 1
      ORDER BY 1
    ) t
  )
  SELECT json_build_object(
    'total_criadas', k.total_criadas,
    'concluidas', k.concluidas,
    'abertas_agora', k.abertas_agora,
    'canceladas', k.canceladas,
    'atrasadas_agora', k.atrasadas_agora,
    'tempo_medio_min', k.tempo_medio_min,
    'tempo_ate_atribuir_min', k.tempo_ate_atribuir_min,
    'sla_total', k.sla_total,
    'sla_cumprido', k.sla_cumprido,
    'por_tipo', pt.j,
    'por_projeto', pj.j,
    'por_status', pst.j,
    'por_dia', pdi.j,
    'idade_abertas', ia.j,
    'etapas', json_build_object(
      'ate_pegar_min', et.ate_pegar_min,
      'ate_comecar_min', et.ate_comecar_min,
      'execucao_min', et.execucao_min,
      'total_min', et.total_min
    ),
    'por_prioridade', pp.j,
    'por_setor', ps.j,
    'por_local', pl.j,
    'por_sublocal', psl.j,
    'por_sistema', psi.j,
    'erros_sentry', es.chamados,
    'ocorrencias_sentry', es.ocorrencias,
    'por_erro_sentry', pes.j,
    'ranking', r.j,
    'por_hora', ph.j,
    'por_dia_semana', pd.j
  )
  INTO result
  FROM kpis k, por_tipo pt, por_projeto pj, por_status pst, por_dia pdi,
       idade_abertas ia, etapas et,
       por_prio pp, por_setor ps, por_local pl, por_sublocal psl,
       por_sistema psi, erros_sentry es, por_erro_sentry pes,
       ranking r, por_hora ph, por_dow pd;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.metricas(
  timestamptz, timestamptz, uuid, uuid, uuid, uuid,
  public.demanda_prioridade, uuid, boolean,
  public.demanda_status, boolean,
  public.ambiente_equipe, text, uuid
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.metricas(
  timestamptz, timestamptz, uuid, uuid, uuid, uuid,
  public.demanda_prioridade, uuid, boolean,
  public.demanda_status, boolean,
  public.ambiente_equipe, text, uuid
) TO authenticated;

NOTIFY pgrst, 'reload schema';
