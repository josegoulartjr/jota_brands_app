-- Fecha para visitantes anonimos as tabelas que nenhuma pagina publica usa.
--
-- Medido em 07/12/2026 contra o app publicado: com a chave anon -- que vem
-- dentro do bundle, como deve vir -- um visitante lia settings, clients,
-- jobs, transactions, invoices, pack_items, job_comments e
-- push_subscriptions por inteiro. settings guarda clickup_token e pix_key.
--
-- Este arquivo trata so o que e seguro fechar de imediato. As tabelas que a
-- pagina /fatura/[token] precisa ler sem login (invoices, jobs, clients,
-- pack_items) NAO estao aqui: fecha-las agora quebraria os links de fatura
-- ja enviados. Elas serao tratadas depois, por uma funcao que devolve
-- apenas a fatura daquele token.
--
-- Depois de rodar, confira que o app logado continua normal: a tela de
-- Relatorio precisa de settings para montar o QR Code do Pix.

-- settings: clickup_token e pix_key. Nenhuma pagina publica le mais esta
-- tabela (a consulta foi removida de /fatura/[token] no commit 6cd144e).
alter table public.settings enable row level security;
drop policy if exists "Authenticated can manage settings" on public.settings;
create policy "Authenticated can manage settings"
  on public.settings for all to authenticated
  using (true) with check (true);

-- transactions: financeiro. So o app logado usa.
alter table public.transactions enable row level security;
drop policy if exists "Authenticated can manage transactions" on public.transactions;
create policy "Authenticated can manage transactions"
  on public.transactions for all to authenticated
  using (true) with check (true);

-- job_comments: comentarios internos.
alter table public.job_comments enable row level security;
drop policy if exists "Authenticated can manage job_comments" on public.job_comments;
create policy "Authenticated can manage job_comments"
  on public.job_comments for all to authenticated
  using (true) with check (true);

-- push_subscriptions: enderecos de notificacao dos dispositivos.
alter table public.push_subscriptions enable row level security;
drop policy if exists "Authenticated can manage push_subscriptions" on public.push_subscriptions;
create policy "Authenticated can manage push_subscriptions"
  on public.push_subscriptions for all to authenticated
  using (true) with check (true);

-- Conferencia: rls_ligada deve ser true nas quatro, e nenhuma delas deve
-- ter politica valendo para anon ou public.
select c.relname as tabela,
       c.relrowsecurity as rls_ligada,
       count(p.policyname) filter (
         where 'anon' = any(p.roles) or 'public' = any(p.roles)
       ) as politicas_para_visitante
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_policies p
    on p.schemaname = n.nspname and p.tablename = c.relname
 where n.nspname = 'public' and c.relkind = 'table'
 group by c.relname, c.relrowsecurity
 order by c.relname;
