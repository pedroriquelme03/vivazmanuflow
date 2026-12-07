-- Governança e Zeladoria são setores separados para receber chamados, mas no checklist
-- são a mesma equipe: o checklist de uma não abre chamado para ela mesma nem para a
-- outra (nem Governança -> Zeladoria, nem Zeladoria -> Governança).
-- Nesses checklists, as perguntas que mandavam chamado para a Governança ou para a
-- Zeladoria voltam a mandar para a Manutenção, como era antes: a camareira acha a
-- cortina solta ou a lâmpada queimada e o chamado vai para quem conserta.
-- O plano de ação continua ligado; só o destino muda. O editor também não deixa mais
-- escolher Governança nem Zeladoria nesses checklists.
-- Precisa de 20261208130000_chamado_governanca_zeladoria.sql. Pode rodar de novo.

UPDATE public.gov_perguntas q
SET chamado_destino = 'manutencao'
FROM public.gov_secoes s
JOIN public.gov_processos p ON p.id = s.processo_id
JOIN public.gov_setores st ON st.id = p.setor_id
WHERE s.id = q.secao_id
  AND st.destino_chamado IS NOT NULL
  AND q.chamado_destino IN ('governanca', 'zeladoria');

-- Planos ainda não enviados (checklists em andamento) seguem o destino novo da pergunta.
UPDATE public.gov_planos_acao pa
SET destino = q.chamado_destino
FROM public.gov_respostas r
JOIN public.gov_perguntas q ON q.id = r.pergunta_id
WHERE r.id = pa.resposta_id
  AND pa.demanda_id IS NULL
  AND pa.destino IS DISTINCT FROM q.chamado_destino;
