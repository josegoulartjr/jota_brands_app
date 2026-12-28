-- ============================================================
-- Carga inicial: lança no Financeiro os jobs que já estão pagos
-- ============================================================
--
-- Por quê: até agora, mover um card para "Pagos" não criava nada no
-- Financeiro. Os jobs já pagos existem no banco, mas o dashboard mostrava
-- apenas os dois lançamentos digitados à mão. Este script cria, de uma vez,
-- a entrada que faltava para cada job pago, com o valor que o próprio app
-- calcula e a data do último dia do mês de competência do job.
--
-- Seguro de rodar mais de uma vez: só insere para jobs que ainda não têm
-- lançamento ligado a eles (transactions.job_id).
--
-- Execute no SQL Editor do Supabase.

insert into public.transactions (description, type, amount, category, date, client_id, job_id)
select
  j.name,
  'entrada',
  case
    when j.type = 'hora'   then coalesce(j.hours, 0) * j.hourly_rate
    when j.type = 'pacote' then case
      when coalesce(j.pack_delivered, 0) >= coalesce(j.pack_total, 10)
        then coalesce(j.fixed_value, 0)
      else 0
    end
    else coalesce(j.fixed_value, 0)
  end as amount,
  'Jobs',
  (make_date(j.period_year, j.period_month, 1) + interval '1 month' - interval '1 day')::date,
  j.client_id,
  j.id
from public.jobs j
where j.status = 'pago'
  and not exists (
    select 1 from public.transactions t where t.job_id = j.id
  )
  and case
    when j.type = 'hora'   then coalesce(j.hours, 0) * j.hourly_rate
    when j.type = 'pacote' then case
      when coalesce(j.pack_delivered, 0) >= coalesce(j.pack_total, 10)
        then coalesce(j.fixed_value, 0)
      else 0
    end
    else coalesce(j.fixed_value, 0)
  end > 0;

-- ---------- Conferência ----------
select
  (select count(*) from public.jobs where status = 'pago') as jobs_pagos,
  (select count(*) from public.jobs j
     where j.status = 'pago'
       and exists (select 1 from public.transactions t where t.job_id = j.id)
  ) as jobs_pagos_com_lancamento,
  (select coalesce(sum(t.amount), 0) from public.transactions t
     where t.category = 'Jobs' and t.type = 'entrada'
  ) as soma_lancada;
