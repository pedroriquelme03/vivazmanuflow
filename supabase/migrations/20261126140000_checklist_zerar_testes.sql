-- Zera os testes do Checklist para começar a usar de verdade (26/11/2026).
--   * APAGA: todos os checklists e registros feitos (inclusive a revisão diária atrasada
--     de 21/10 e os registros da Recreação), as respostas, os planos de ação e os
--     relatórios diários das UHs. Com isso Kanban, relatórios, fechamento do mês e
--     métricas da Recreação voltam a zero.
--   * FICA: pessoas, equipes, setores, colaboradores, locais/UHs, itens dos locais,
--     ocupação do hotel e os modelos de checklist (seções e perguntas).
--   * Chamados da Manutenção não são tocados (o plano de ação só perde o vínculo).
--   * Fotos já enviadas ficam no Storage (sem uso); não atrapalham.
-- Roda tudo de uma vez: se der erro em qualquer parte, nada é apagado.
-- NÃO TEM VOLTA. Pode rodar de novo (na segunda vez não apaga nada).

CREATE TEMP TABLE IF NOT EXISTS _zerar_checklist (o_que text, apagados bigint);
TRUNCATE _zerar_checklist;

INSERT INTO _zerar_checklist
SELECT 'Checklists e registros', count(*) FROM public.gov_inspecoes
UNION ALL SELECT 'Respostas', count(*) FROM public.gov_respostas
UNION ALL SELECT 'Planos de ação', count(*) FROM public.gov_planos_acao
UNION ALL SELECT 'Relatórios diários das UHs', count(*) FROM public.gov_relatorios_diarios;

-- Na ordem das ligações (planos → respostas → checklists; UHs do relatório → relatório).
DELETE FROM public.gov_planos_acao;
DELETE FROM public.gov_respostas;
DELETE FROM public.gov_inspecoes;
DELETE FROM public.gov_relatorio_uhs;
DELETE FROM public.gov_relatorios_diarios;

-- Confere: quanto saiu e o que ficou.
SELECT o_que, apagados, 0::bigint AS sobrou FROM _zerar_checklist
UNION ALL SELECT 'Modelos de checklist (ficam)', 0, count(*) FROM public.gov_processos
UNION ALL SELECT 'Perguntas (ficam)', 0, count(*) FROM public.gov_perguntas
UNION ALL SELECT 'Colaboradores (ficam)', 0, count(*) FROM public.gov_camareiras
UNION ALL SELECT 'Setores (ficam)', 0, count(*) FROM public.gov_setores;
