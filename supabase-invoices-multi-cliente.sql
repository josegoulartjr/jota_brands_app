-- Selecao multipla de clientes numa mesma fatura.
--
-- Ate aqui invoices tinha uma unica coluna client_id, com tres estados
-- possiveis: um cliente, ou NULL para "todos os clientes". Nao havia como
-- dizer "CLARIO e ASMUBE, e so eles".
--
-- client_ids guarda o conjunto escolhido. A coluna client_id continua
-- existindo e segue preenchida quando ha um cliente so, para que as
-- faturas ja geradas continuem abrindo normalmente.
--
-- Leitura das duas colunas, na aplicacao:
--   client_ids preenchido  -> vale a lista
--   so client_id           -> fatura antiga, um cliente
--   os dois vazios         -> todos os clientes
--
-- RODE ESTE ARQUIVO ANTES DE PUBLICAR A NOVA VERSAO DO APP.
-- Sem a coluna, o botao "Gerar Link" passa a falhar.

alter table public.invoices
  add column if not exists client_ids uuid[];

-- Conferencia: client_ids deve aparecer na lista, como ARRAY.
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'invoices'
 order by ordinal_position;
