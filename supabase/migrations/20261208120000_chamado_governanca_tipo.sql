-- Governança e Zeladoria passam a receber chamados (como Manutenção e TI).
--
-- RODE ESTE ARQUIVO SOZINHO, antes de 20261208130000_chamado_governanca_zeladoria.sql.
-- O Postgres não deixa usar um valor novo de enum na mesma transação em que ele
-- foi criado, e o SQL Editor do Supabase roda o arquivo inteiro numa transação.
-- Pode rodar de novo.

ALTER TYPE public.ambiente_equipe ADD VALUE IF NOT EXISTS 'governanca';
ALTER TYPE public.ambiente_equipe ADD VALUE IF NOT EXISTS 'zeladoria';
