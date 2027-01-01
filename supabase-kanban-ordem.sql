-- Ordem livre dos cards no Kanban.
--
-- Acrescenta uma coluna vazia; não apaga nem altera dado existente.
-- Execute no SQL Editor do Supabase ANTES de publicar esta versão.

alter table public.jobs
  add column if not exists kanban_position integer;

-- Faz a API do Supabase enxergar a coluna na hora.
notify pgrst, 'reload schema';
