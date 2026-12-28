-- ============================================================
-- Lixeira e faturas como documento
-- ============================================================
--
-- Por quê: em 28/12/2026 ficou provado que a base de jobs de outubro/2026
-- desapareceu — a fatura daquele mês foi gerada em 04/11 e hoje não há
-- nenhum job da competência. Nada permitia recuperar: excluir apagava a
-- linha de vez, e a fatura não guardava o próprio conteúdo (a página montava
-- a lista lendo os jobs na hora).
--
-- Esta migração corrige as duas coisas:
--   deleted_at  -> excluir passa a mandar para a lixeira, nunca apaga sozinho
--   snapshot    -> a fatura passa a guardar o que o cliente recebeu
--
-- Nada aqui apaga ou altera dado existente. Só acrescenta colunas.
--
-- Execute no SQL Editor do Supabase.

-- ---------- Lixeira ----------
alter table public.jobs
  add column if not exists deleted_at timestamptz;

alter table public.transactions
  add column if not exists deleted_at timestamptz;

-- Índices parciais: as telas sempre pedem o que NÃO está na lixeira.
create index if not exists idx_jobs_vivos
  on public.jobs(created_at) where deleted_at is null;

create index if not exists idx_transactions_vivas
  on public.transactions(date) where deleted_at is null;

-- ---------- A fatura vira documento ----------
alter table public.invoices
  add column if not exists snapshot jsonb;

alter table public.invoices
  add column if not exists total numeric(10,2);

-- Quando uma fatura é refeita, a anterior aponta para a nova e continua
-- abrindo com o conteúdo que o cliente recebeu.
alter table public.invoices
  add column if not exists substituida_por uuid references public.invoices(id) on delete set null;

-- ---------- Coluna que faltava: gerar fatura estava quebrado ----------
-- A tela de Relatório lê e grava invoices.client_ids (seleção de vários
-- clientes), mas a coluna nunca foi criada no banco. Resultado: a consulta
-- falhava e o link da fatura não era gerado.
alter table public.invoices
  add column if not exists client_ids uuid[];

-- ---------- Fim da cascata silenciosa ----------
-- jobs.client_id estava como ON DELETE CASCADE: excluir UM cliente apagava,
-- sem avisar, TODOS os jobs dele (e, em cascata, os itens de pacote e os
-- comentários). Passa a ser RESTRICT: o banco recusa excluir um cliente que
-- ainda tem jobs. A tela passa a dizer quantos são e manda para a lixeira.

alter table public.jobs
  drop constraint if exists jobs_client_id_fkey;

alter table public.jobs
  add constraint jobs_client_id_fkey
  foreign key (client_id) references public.clients(id) on delete restrict;

-- ---------- Retrato diário do banco ----------
-- Guarda, todo dia, uma cópia de tudo. Se algo sumir, dá para ver o que
-- existia ontem e repor. Nada aqui é apagado automaticamente.
create table if not exists public.snapshots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  tipo text not null default 'diario',
  total_jobs integer,
  total_clientes integer,
  total_lancamentos integer,
  conteudo jsonb not null
);

alter table public.snapshots enable row level security;

drop policy if exists "snapshots sao do dono" on public.snapshots;
create policy "snapshots sao do dono" on public.snapshots
  for all to authenticated using (true) with check (true);

create index if not exists idx_snapshots_data on public.snapshots(created_at desc);

-- ---------- Conferência ----------
select
  (select count(*) from information_schema.columns
     where table_schema='public' and table_name='jobs' and column_name='deleted_at') as jobs_deleted_at,
  (select count(*) from information_schema.columns
     where table_schema='public' and table_name='transactions' and column_name='deleted_at') as transactions_deleted_at,
  (select count(*) from information_schema.columns
     where table_schema='public' and table_name='invoices' and column_name='snapshot') as invoices_snapshot,
  (select count(*) from information_schema.columns
     where table_schema='public' and table_name='invoices' and column_name='total') as invoices_total,
  (select count(*) from information_schema.columns
     where table_schema='public' and table_name='invoices' and column_name='substituida_por') as invoices_substituida_por,
  (select count(*) from public.jobs where deleted_at is not null) as jobs_na_lixeira,
  (select confdeltype::text from pg_constraint where conname='jobs_client_id_fkey') as cascata_jobs_r_e_restrict,
  (select count(*) from information_schema.tables
     where table_schema='public' and table_name='snapshots') as tabela_snapshots,
  (select count(*) from information_schema.columns
     where table_schema='public' and table_name='invoices' and column_name='client_ids') as invoices_client_ids;
