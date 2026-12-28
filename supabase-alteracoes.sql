-- ============================================================
-- Alterações: liga a cobrança extra ao job original
-- ============================================================
--
-- Por quê: quando o escopo de um job já fechado muda, a cobrança extra
-- precisa virar um job próprio — para aparecer no Kanban, somar no Financeiro
-- e ter linha própria na fatura — sem perder a ligação com o job original.
-- `parent_job_id` é essa ligação. Apagar o original não apaga a alteração:
-- a cobrança já aconteceu, então o campo apenas fica nulo.
--
-- Execute no SQL Editor do Supabase.

-- As constraints reais desta base: o SQL Editor mostra só o resultado do
-- último comando, então rode esta consulta sozinha, antes do resto, se quiser
-- conferir (o supabase-schema.sql do repositório está desatualizado: não
-- conhece o status 'pago' nem o tipo 'pacote').
--
--   select conname, pg_get_constraintdef(oid) as definicao
--   from pg_constraint
--   where conrelid = 'public.jobs'::regclass and contype = 'c'
--   order by conname;

-- ---------- Migração ----------
alter table public.jobs
  add column if not exists parent_job_id uuid
  references public.jobs(id) on delete set null;

create index if not exists idx_jobs_parent_job_id
  on public.jobs(parent_job_id);

-- ---------- Conferência ----------
select
  (select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'jobs'
       and column_name = 'parent_job_id') as coluna_existe,
  (select count(*) from pg_indexes
     where schemaname = 'public' and indexname = 'idx_jobs_parent_job_id') as indice_existe,
  (select count(*) from public.jobs where parent_job_id is not null) as alteracoes_existentes;
