-- Politica de acesso da tabela invoices.
--
-- A tabela invoices foi criada direto no painel do Supabase, com RLS ligado e
-- nenhuma politica cadastrada. No Postgres isso significa "ninguem entra" -- nem
-- o usuario logado. Resultado: o botao "Gerar Link" falhava com
--   new row violates row-level security policy for table "invoices"
-- e o PDF saia sem o link do botao "Acessar fatura".
--
-- Rode este arquivo no SQL Editor do Supabase.

alter table public.invoices enable row level security;

drop policy if exists "Authenticated can manage invoices" on public.invoices;

create policy "Authenticated can manage invoices"
  on public.invoices
  for all
  to authenticated
  using (true)
  with check (true);

-- Conferencia: deve listar a politica acima.
select policyname, cmd, roles
  from pg_policies
 where schemaname = 'public' and tablename = 'invoices';
