# Lixeira e Histórico de Faturas — Desenho

**Data:** 28/12/2026
**Origem:** perda confirmada da base de jobs de outubro/2026. A fatura de
outubro foi gerada em 04/11/2026 e hoje não há nenhum job daquela
competência. Nenhum caminho de recuperação existia: o plano gratuito do
Supabase não guarda backup, não havia tempo apontado no ClickUp, e a fatura
não guardava o próprio conteúdo.

## Por quê

Duas falhas de desenho permitiram que a perda fosse silenciosa e
irreversível:

1. **Excluir apaga de verdade.** O botão de lixeira no card remove a linha do
   banco depois de um único `confirm()`. Não há lixeira, não há como desfazer,
   não há registro de que existiu.
2. **A fatura não é um documento, é uma consulta.** `invoices` guarda apenas
   cliente, mês, ano, data e token. A página monta a lista lendo os jobs na
   hora. Se o job muda de valor, a fatura que o cliente recebeu muda junto. Se
   o job some, a fatura fica em branco.

## Objetivos

- Nada que o usuário exclui sai do banco sem ele mandar explicitamente.
- Uma fatura gerada nunca mais muda de conteúdo.
- Existe uma tela onde ele vê o histórico das faturas geradas, com filtros.

## Não-objetivos

- Recuperar os dados de outubro. Não há de onde.
- Auditoria geral de alterações (quem mudou o quê e quando) — fora de escopo.
- Mudar o visual da fatura que o cliente vê.

## Anti-objetivo

Uma lixeira que esvazia sozinha. Qualquer expurgo automático reintroduz
exatamente o problema que isto existe para resolver.

## Decisões

### 1. Lixeira

- `jobs.deleted_at timestamptz null` e `transactions.deleted_at timestamptz null`.
- Excluir um job grava `deleted_at` em vez de apagar. O lançamento ligado a
  ele vai junto para a lixeira, para o Financeiro não contar dinheiro de um
  job que não está mais no quadro.
- Toda consulta de job e de lançamento passa a filtrar `deleted_at is null`.
- Tela **Lixeira**: o que foi excluído, quando, o valor, e **Restaurar**
  (traz o job e o lançamento de volta).
- **Apagar definitivamente** existe, item a item, com aviso de que não tem
  volta. **Nunca automático, nunca por tempo.**

### 2. A fatura vira documento

- `invoices.snapshot jsonb` e `invoices.total numeric`.
- Ao gerar a fatura, o app congela ali: cada job com nome, cliente, tipo,
  valor, link do ClickUp e os conteúdos do pacote, mais o total.
- A página da fatura passa a renderizar a partir do snapshot.
- **Faturas antigas (sem snapshot) continuam renderizando ao vivo**, para não
  quebrar os links já enviados aos clientes.

### 3. Histórico de Faturas

- Tela nova listando as faturas congeladas: competência, cliente(s), data de
  geração, total, nº de jobs, e o link (abrir/copiar).
- **Filtros: cliente, competência (mês/ano) e data de geração (intervalo).**
  Decisão do usuário, 28/12.
- **As 6 faturas antigas não aparecem nesta tela**, por não terem conteúdo
  registrado. Decisão do usuário, 28/12. As linhas continuam no banco; nada é
  apagado.

### 4. A fatura nasce definitiva

Decisão do usuário, 28/12, nas palavras dele: *"se eu gerei uma fatura, é
porque tudo do mês foi feito e entregue"*. Gerar a fatura é o ato de fechar o
mês. Logo:

- A fatura congela **no momento da geração**. Não há botão de fechar, nem
  versão nova a cada job que entra.
- Gerar a fatura de um mês que já tem fatura **cria uma versão nova**, com
  link novo. A anterior fica no Histórico marcada como substituída e continua
  abrindo com o conteúdo que o cliente recebeu. Não existe botão separado de
  "refazer": gerar de novo é refazer. Decisão do usuário, 28/12 ("de qualquer
  forma, o A resolve").
- **Se nada mudou** desde a última versão, gerar de novo devolve a mesma
  fatura em vez de criar uma cópia. Um clique repetido não deve encher o
  Histórico de versões idênticas. (Minha decisão.)

## Abordagens consideradas

- **Gatilho no banco** para congelar a fatura: rejeitada. A regra de valor
  já vive em `calculateJobValue`, no código, e duplicá-la em SQL cria duas
  verdades sobre dinheiro.
- **Exclusão com confirmação mais dura** em vez de lixeira: rejeitada. Não
  resolve — a perda continua irreversível, só fica mais chata.
- **Auditoria completa** (tabela de histórico de toda alteração): rejeitada
  por ora. Resolve mais do que o problema atual e atrasa o que urge.
