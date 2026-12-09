-- Envio do relatório do checklist finalizado.
-- 1) Cada modelo de checklist guarda os e-mails que recebem o relatório sozinhos
--    quando um checklist dele é finalizado (vazio = não envia).
-- 2) Cada checklist aplicado ganha um código secreto para o link do relatório que
--    abre sem login (/relatorio/<codigo>), usado no e-mail e no WhatsApp. O link
--    vale 30 dias depois da finalização (a conferência é no código do site).
-- 2b) Opção por modelo: mandar também uma cópia para quem aplicou (e-mail do cadastro
--     da pessoa em usuarios.email). Desligada por padrão.
-- 3) Guarda quando o envio automático saiu (ou o erro), para não mandar duas vezes.
-- Pode rodar de novo.

ALTER TABLE public.gov_processos
  ADD COLUMN IF NOT EXISTS emails_relatorio text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS copia_aplicador boolean NOT NULL DEFAULT false;

ALTER TABLE public.gov_inspecoes
  ADD COLUMN IF NOT EXISTS relatorio_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS relatorio_enviado_em timestamptz,
  ADD COLUMN IF NOT EXISTS relatorio_envio_erro text;

CREATE UNIQUE INDEX IF NOT EXISTS gov_inspecoes_relatorio_token_key
  ON public.gov_inspecoes (relatorio_token);

NOTIFY pgrst, 'reload schema';
