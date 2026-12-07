-- Revisão das perguntas dos checklists: para onde vai o chamado do plano de ação.
-- Gerado a partir de docs/revisao-plano-de-acao.csv (proposta para aprovar antes de rodar).
-- 85 para Governança, 222 para Zeladoria, 8 para TI (contando Pós-Checkout e a cópia da Ronda).
-- As demais seguem para a Manutenção.
--
-- Perguntas importadas do sistema anterior (ids fixos: md5 do id de origem), mais o
-- Checklist Pós-Checkout (criado antes da importação; no banco os ids das perguntas não são
-- os do arquivo, então acha pelo checklist e pelo texto): limpeza e arrumação da UH vão
-- para a Governança; TV e ar-condicionado ficam na Manutenção.
UPDATE public.gov_perguntas q
SET chamado_destino = v.destino::public.ambiente_equipe,
    plano_acao = true
FROM (VALUES
  ('A cama está arrumada corretamente?', 'governanca'),
  ('A roupa de cama foi trocada?', 'governanca'),
  ('O piso está limpo e sem detritos?', 'governanca'),
  ('Móveis e superfícies estão sem poeira?', 'governanca'),
  ('O frigobar foi conferido e reabastecido?', 'governanca'),
  ('A TV e o controle estão funcionando?', 'manutencao'),
  ('O ar-condicionado está funcionando e limpo?', 'manutencao'),
  ('O vaso sanitário está limpo e higienizado?', 'governanca'),
  ('O box e o chuveiro estão limpos?', 'governanca'),
  ('A pia e a bancada estão limpas?', 'governanca'),
  ('As toalhas foram trocadas?', 'governanca'),
  ('Os amenities foram repostos?', 'governanca'),
  ('O espelho está limpo e sem manchas?', 'governanca')
) AS v(texto, destino), public.gov_secoes s, public.gov_processos p
WHERE s.id = q.secao_id
  AND p.id = s.processo_id
  AND lower(trim(p.nome)) = 'checklist pós-checkout'
  AND lower(trim(q.texto)) = lower(v.texto)
  AND q.tipo = 'sim_nao'
  AND (q.chamado_destino IS DISTINCT FROM v.destino::public.ambiente_equipe OR q.plano_acao IS DISTINCT FROM true);

-- Cópias feitas no editor (ids novos): "SUPERVISÃO NOTURNA - RONDA OPERACIONAL" é cópia
-- da "RONDA OPERACIONAL". Cada pergunta da cópia segue a original de mesma seção e texto.
UPDATE public.gov_perguntas c
SET chamado_destino = o.chamado_destino,
    plano_acao = c.plano_acao OR o.plano_acao
FROM (
  SELECT DISTINCT ON (cq.id) cq.id, oq.chamado_destino, oq.plano_acao
  FROM public.gov_perguntas cq
  JOIN public.gov_secoes cs ON cs.id = cq.secao_id
  JOIN public.gov_processos cp ON cp.id = cs.processo_id
  JOIN public.gov_processos op ON upper(trim(op.nome)) = 'RONDA OPERACIONAL'
  JOIN public.gov_secoes os ON os.processo_id = op.id AND upper(trim(os.nome)) = upper(trim(cs.nome))
  JOIN public.gov_perguntas oq ON oq.secao_id = os.id
                              AND lower(trim(oq.texto)) = lower(trim(cq.texto))
                              AND oq.tipo = 'sim_nao'
  WHERE upper(trim(cp.nome)) = 'SUPERVISÃO NOTURNA - RONDA OPERACIONAL'
  ORDER BY cq.id, oq.ordem
) AS o
WHERE c.id = o.id
  AND c.tipo = 'sim_nao'
  AND (c.chamado_destino IS DISTINCT FROM o.chamado_destino OR c.plano_acao IS DISTINCT FROM (c.plano_acao OR o.plano_acao));

-- Planos ainda não enviados (checklists em andamento) seguem o destino novo da pergunta.
UPDATE public.gov_planos_acao pa
SET destino = q.chamado_destino
FROM public.gov_respostas r
JOIN public.gov_perguntas q ON q.id = r.pergunta_id
WHERE r.id = pa.resposta_id
  AND pa.demanda_id IS NULL
  AND pa.destino IS DISTINCT FROM q.chamado_destino;
