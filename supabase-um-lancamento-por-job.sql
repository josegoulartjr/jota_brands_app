-- ============================================================
-- Um lançamento por job: trava de duplicata no próprio banco
-- ============================================================
--
-- Por quê: o app confere se o job já tem lançamento antes de criar o próximo,
-- mas essa conferência é leitura seguida de escrita. Com o celular e o
-- computador abertos ao mesmo tempo, duas sessões podem marcar o mesmo job
-- como pago quase juntas e passar as duas pela conferência — e aí ficam dois
-- lançamentos do mesmo dinheiro, que nada mais detecta depois.
--
-- Este índice faz o banco recusar o segundo. O app já traduz o erro 23505
-- ("já existe um registro com esses dados") em aviso na tela.
--
-- Lançamentos digitados à mão (job_id nulo) continuam livres: o índice é
-- parcial e não os alcança.
--
-- Execute no SQL Editor do Supabase, DEPOIS da carga inicial.

-- Se esta consulta trouxer alguma linha, há duplicata e o índice não vai subir.
-- Resolva apagando a linha repetida antes de seguir.
select job_id, count(*) as quantos, sum(amount) as soma
from public.transactions
where job_id is not null
group by job_id
having count(*) > 1;

create unique index if not exists uniq_transactions_job_id
  on public.transactions(job_id)
  where job_id is not null;

-- ---------- Conferência ----------
select count(*) as indice_existe
from pg_indexes
where schemaname = 'public' and indexname = 'uniq_transactions_job_id';
