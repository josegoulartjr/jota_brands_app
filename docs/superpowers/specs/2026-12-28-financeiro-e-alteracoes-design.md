# Financeiro automático e cobrança de alterações

Data: 28/12/2026
Autor: José Goulart Júnior (decisões) / Claude (redação)

## Intenção e o porquê

O app tem duas ilhas que nunca se falaram: o **Kanban**, onde o trabalho
anda até ser pago, e o **Financeiro**, um livro-caixa manual. Mover um card
para "Pagos" só troca o status do job. Nada chega ao Financeiro.

O resultado prático: a tela do Financeiro tem dois lançamentos digitados à
mão em julho de 2026, enquanto o Kanban registra nove jobs pagos somando
R$ 670,00. Os dois números nunca batem, e manter o Financeiro em dia
exigiria redigitar tudo.

Em paralelo, há um segundo buraco. Quando um job já fechado sofre uma
alteração fora do escopo, ela precisa ser cobrada à parte. O card de origem
no ClickUp é o mesmo (com prefixo "ALT 3", por exemplo), e ao tentar
reimportá-lo o app responde "Este card já foi importado" e encerra o
assunto. Não existe hoje nenhuma forma de lançar essa cobrança extra.

Os dois problemas se encaixam: uma alteração é trabalho que será cobrado e
pago, logo precisa percorrer o mesmo caminho até o Financeiro.

## Objetivos

1. Mover um card para "Pagos" cria automaticamente uma entrada no
   Financeiro, com valor, cliente, data e vínculo ao job de origem.
2. Os nove jobs já pagos passam a constar no Financeiro, para que o
   histórico seja real desde o começo.
3. Existe uma forma clara de cobrar uma alteração sobre um job já fechado,
   sem tocar no job original.
4. A alteração percorre o fluxo normal e, quando paga, entra no Financeiro
   como qualquer outro trabalho.

## Não-objetivos

- Esvaziar a coluna "Pagos". O usuário decidiu mantê-la como está.
- Alterar como as faturas já emitidas são calculadas.
- Controle de recebimento parcial ou parcelamento.
- Conciliação bancária.

## Anti-objetivos (o que tornaria isto um fracasso)

- **Automatismo invisível.** O usuário passou um dia inteiro sem conseguir
  diagnosticar uma falha porque o app escondia o que fazia. Toda ação
  automática aqui precisa ser anunciada na tela e reversível por ele.
- **Lançamento duplicado.** Um job que sai de "Pagos" e volta não pode
  gerar uma segunda entrada no Financeiro.
- **Reescrever história.** O valor e a fatura de um job já faturado ou pago
  não podem mudar por causa de uma alteração posterior.
- **Perder a proteção contra duplicata na importação.** Importar o mesmo
  job duas vezes por engano deve continuar impossível.

## Restrições

- **O banco ao vivo é a fonte da verdade.** `supabase-schema.sql` está
  desatualizado: não conhece o status `pago` nem o tipo `pacote`, ambos em
  uso. Qualquer migração precisa conferir as constraints reais antes de
  alterá-las.
- `transactions.job_id` já existe no banco, com `ON DELETE SET NULL`, e
  nunca foi preenchido. A ligação já estava prevista; falta usá-la.
- A fatura do cliente (`/fatura/[token]`) lista **uma linha por job**, com
  o nome ligado à URL do ClickUp.
- O projeto roda no plano gratuito do Supabase.

## Abordagens consideradas

### Para o lançamento automático no Financeiro

**A — O app lança no momento em que o card é movido (escolhida).**
Ao soltar o card em "Pagos", o app troca o status e insere a transação,
avisando na tela: "Lançado no Financeiro: R$ 120,00". O usuário pode
corrigir o valor ou a data no Financeiro sem tocar no card.
*Troca:* só funciona pelo app; uma mudança de status feita direto no banco
não gera lançamento.

**B — Gatilho no Postgres.** Uma regra no banco dispara sempre que um job
vira `pago`, venha de onde vier. Sempre consistente, mas invisível para o
usuário — exatamente o tipo de comportamento oculto que já lhe custou caro.
*Descartada por conflitar com o anti-objetivo do automatismo invisível.*

**C — O Financeiro deriva dos jobs pagos, sem gravar nada.** Zero risco de
dessincronia, mas elimina data de pagamento, valor recebido diferente do
cobrado e qualquer correção manual. O Financeiro viraria espelho, não
controle. *Descartada por engessar o uso real.*

**Escolha do usuário: A.**

### Para a cobrança de alterações

**Linha separada, como job próprio (escolhida).** A alteração é um job
normal com um laço para o original. Anda sozinha pelo fluxo, aparece na
fatura como linha própria com seu link do ClickUp, e pode ser paga em mês
diferente do original.

**Valor somado ao job original.** Fatura mais enxuta, mas o cliente vê o
preço subir sem enxergar o motivo, e é impossível quando o original já foi
faturado. *Descartada.*

**Escolha do usuário: linha separada.** O usuário delegou a forma de uso
("quero do jeito que achar melhor"); o desenho de interação abaixo é
proposta de Claude, aprovada por ele.

## O desenho

### Lançamento automático

Quando um card passa a ter status `pago` — por arrasto individual ou por
movimentação em lote — o app insere uma transação:

| campo | valor |
|---|---|
| `type` | `entrada` |
| `amount` | valor calculado do job (mesma regra da tela) |
| `description` | nome do job |
| `client_id` | cliente do job |
| `job_id` | id do job |
| `date` | data de hoje |
| `category` | `Jobs` |

Antes de inserir, o app verifica se já existe transação com aquele
`job_id`. Se existir, não cria outra.

O usuário vê um aviso nomeando o valor lançado. Em lote, um aviso com o
total e a quantidade.

Se a inserção falhar, o status **continua mudando** (o card não pode travar
por causa do Financeiro), mas o usuário é avisado de que o lançamento não
foi feito, com o motivo real — usando `descreverFalha`.

### Saída de "Pagos"

Se um job deixa de ser `pago`, o app remove a transação vinculada e avisa.
O Financeiro não pode afirmar que algo foi recebido quando o quadro diz que
não foi.

### Carga inicial

Script SQL de execução única que cria as entradas dos jobs já `pago` que
ainda não têm transação. Entregue como arquivo no repositório, no padrão
dos outros `supabase-*.sql`, para o usuário rodar e conferir.

### Alterações

Nova coluna `jobs.parent_job_id` (UUID, nulo, referência a `jobs(id)`,
`ON DELETE SET NULL`). Job com esse campo preenchido é uma alteração.

**Dois caminhos de criação:**

1. **Pelo card** — opção "Cobrar alteração" no menu do job. Abre o
   formulário com cliente, link do ClickUp e nome sugerido já preenchidos.
2. **Pelo link do ClickUp** — colar uma URL já importada deixa de ser um
   beco sem saída e passa a oferecer: *"Este card já está lançado como
   'Boleto Fevereiro'. Quer cobrar uma alteração dele?"*

**Regras:**

- Nome sugerido: `<nome do original> — ALT <n>`, onde `n` é a quantidade de
  alterações existentes daquele job mais um. Editável.
- Período: mês e ano atuais, não os do original. Editável.
- Status inicial: `concluido` (coluna Backlog).
- Cliente e `clickup_url`: herdados do original.
- O job original não é modificado em nada.
- A trava de duplicata na importação passa a valer apenas para jobs sem
  `parent_job_id`. Continua impossível importar o mesmo job como original
  duas vezes.

**Na tela:**

- O card da alteração exibe o selo `ALT` e a linha "alteração de \<nome do
  original\>".
- O card do original exibe, quando houver, "↳ N alteração(ões) · + R$ X".
- A fatura lista a alteração como linha própria, com seu link do ClickUp.

## O que fica a cargo de quem implementa

- Onde exatamente encaixar a opção "Cobrar alteração" no menu do card,
  respeitando o layout atual.
- Forma do selo `ALT` dentro do sistema visual existente.
- Se a carga inicial usa a data de hoje ou o período do job como `date`
  (recomendação: o último dia do mês de competência, por ser mais fiel ao
  histórico).
- Textos exatos dos avisos, seguindo o tom já usado no app.
