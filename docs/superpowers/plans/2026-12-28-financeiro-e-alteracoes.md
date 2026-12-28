# Financeiro automático e cobrança de alterações — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mover um card para "Pagos" passa a lançar a entrada no Financeiro automaticamente, e passa a existir uma forma de cobrar alterações sobre um job já fechado.

**Architecture:** A lógica que decide o conteúdo de um lançamento e o nome/numeração de uma alteração vive em módulos puros e testados (`src/lib/financeiro-jobs.ts`, `src/lib/alteracoes.ts`). As telas do Kanban e dos Jobs apenas chamam essas funções e cuidam do aviso na tela. O vínculo job↔lançamento usa `transactions.job_id`, que já existe no banco. A alteração é um job comum com `jobs.parent_job_id` preenchido.

**Tech Stack:** Next.js 15 (App Router), React, TypeScript, Supabase (Postgres + Auth), Tailwind, react-hot-toast. Testes: Vitest (introduzido na Task 1).

**Spec:** `docs/superpowers/specs/2026-12-28-financeiro-e-alteracoes-design.md`

## Global Constraints

- **O banco ao vivo é a fonte da verdade.** `supabase-schema.sql` está desatualizado: não conhece o status `pago` nem o tipo `pacote`, ambos em uso. Toda migração confere a constraint real antes de alterá-la.
- **Nenhum automatismo silencioso.** Toda ação automática é anunciada na tela e reversível pelo usuário.
- Erros de banco são exibidos com `descreverFalha` / `descreverErroInesperado` de `src/lib/erros.ts`. Nunca "Erro ao salvar".
- Categoria dos lançamentos gerados por job: `Jobs`. Tipo: `entrada`.
- Nome sugerido de alteração: `<nome do original> — ALT <n>` (travessão `—`, espaços em volta).
- O job original nunca é modificado ao criar uma alteração.
- Scripts SQL ficam na raiz, no padrão `supabase-<assunto>.sql`, com comentário explicando o porquê e uma consulta de conferência ao final.
- Textos de interface em português, com acentuação correta.

## Review Focus

1. **Job de valor zero** (`hours` nulo e `fixed_value` nulo) movido para Pagos: não deve criar lançamento de R$ 0,00 silenciosamente — Task 2 testa que `montarLancamentoDoJob` devolve `null`.
2. **Job sem cliente** não pode quebrar a inserção: `client_id` é obrigatório em `jobs`, mas o lançamento deve tolerar cliente ausente — Task 2 testa `client_id` ausente.
3. **Movimentação em lote** com um job já lançado e outro não: só o segundo gera lançamento, e o aviso informa o número correto — Task 4 testa a contagem.
4. **Job pago que volta para Faturados e é pago de novo**: não pode gerar dois lançamentos — Task 3 testa o guarda de duplicata nas duas direções.
5. **Alteração de alteração**: a numeração conta apenas filhas do mesmo original, e o nome não acumula sufixos (`— ALT 1 — ALT 1`) — Task 6 testa a partir de um nome que já contém `ALT`.

---

### Task 1: Base de testes

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `src/lib/__tests__/smoke.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: comando `npm test` (Vitest em modo run), resolvendo o alias `@/` para `src/`.

- [ ] **Step 1: Instalar o Vitest**

Run: `npm install -D vitest @vitejs/plugin-react vite-tsconfig-paths`

- [ ] **Step 2: Criar `vitest.config.ts`**

Usa `vite-tsconfig-paths` para que `@/lib/...` resolva nos testes, e `environment: 'node'` (a lógica testada é pura).

- [ ] **Step 3: Adicionar o script `"test": "vitest run"` em `package.json`**

- [ ] **Step 4: Escrever o teste de fumaça**

```ts
import { describe, it, expect } from 'vitest'
import { formatCurrency } from '@/lib/utils'

describe('base de testes', () => {
  it('resolve o alias @/ e roda', () => {
    expect(formatCurrency(120)).toContain('120')
  })
})
```

- [ ] **Step 5: Rodar**

Run: `npm test`
Expected: PASS, 1 teste.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts src/lib/__tests__/smoke.test.ts
git commit -m "chore: adiciona Vitest para a logica pura do app"
```

---

### Task 2: Montagem do lançamento a partir de um job

**Files:**
- Create: `src/lib/financeiro-jobs.ts`
- Create: `src/lib/__tests__/financeiro-jobs.test.ts`

**Interfaces:**
- Consumes: `calculateJobValue` de `@/lib/utils`.
- Produces:
  ```ts
  export interface LancamentoDeJob {
    description: string
    type: 'entrada'
    amount: number
    category: 'Jobs'
    date: string        // YYYY-MM-DD
    client_id?: string
    job_id: string
  }
  export function montarLancamentoDoJob(
    job: { id: string; name: string; client_id?: string; type: string; hours?: number | null; hourly_rate: number; fixed_value?: number | null; pack_delivered?: number | null; pack_total?: number | null },
    hoje: Date
  ): LancamentoDeJob | null
  ```

- [ ] **Step 1: Escrever os testes que falham**

```ts
const base = { id: 'j1', name: 'Boleto Fevereiro', client_id: 'c1', type: 'hora', hours: 1, hourly_rate: 120 }
const hoje = new Date('2026-12-28T10:00:00Z')

it('monta o lancamento com valor, cliente e data de hoje', () => {
  const l = montarLancamentoDoJob(base, hoje)
  expect(l).toEqual({
    description: 'Boleto Fevereiro', type: 'entrada', amount: 120,
    category: 'Jobs', date: '2026-12-28', client_id: 'c1', job_id: 'j1',
  })
})

it('devolve null quando o job nao tem valor', () => {
  expect(montarLancamentoDoJob({ ...base, hours: null, hourly_rate: 120 }, hoje)).toBeNull()
})

it('aceita job sem cliente', () => {
  const l = montarLancamentoDoJob({ ...base, client_id: undefined }, hoje)
  expect(l?.client_id).toBeUndefined()
  expect(l?.amount).toBe(120)
})

it('usa o valor fechado quando o job e do tipo fechado', () => {
  const l = montarLancamentoDoJob({ ...base, type: 'fechado', hours: null, fixed_value: 300 }, hoje)
  expect(l?.amount).toBe(300)
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, `montarLancamentoDoJob` não existe.

- [ ] **Step 3: Implementar `montarLancamentoDoJob` em `src/lib/financeiro-jobs.ts`**

Calcula o valor com `calculateJobValue`; devolve `null` quando o valor é zero ou negativo. A data sai de `hoje` em `YYYY-MM-DD` no fuso local.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/financeiro-jobs.ts src/lib/__tests__/financeiro-jobs.test.ts
git commit -m "feat: monta o lancamento financeiro a partir de um job"
```

---

### Task 3: Guarda de duplicata e sincronia com a saída de Pagos

**Files:**
- Modify: `src/lib/financeiro-jobs.ts`
- Modify: `src/lib/__tests__/financeiro-jobs.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function decidirSincronia(
    statusAnterior: string,
    statusNovo: string,
    jaTemLancamento: boolean
  ): 'criar' | 'remover' | 'nada'
  ```

- [ ] **Step 1: Escrever os testes que falham**

```ts
it('cria quando entra em pago sem lancamento', () => {
  expect(decidirSincronia('faturado', 'pago', false)).toBe('criar')
})
it('nao cria de novo quando ja existe lancamento', () => {
  expect(decidirSincronia('faturado', 'pago', true)).toBe('nada')
})
it('remove quando sai de pago tendo lancamento', () => {
  expect(decidirSincronia('pago', 'faturado', true)).toBe('remover')
})
it('nada a fazer ao sair de pago sem lancamento', () => {
  expect(decidirSincronia('pago', 'faturado', false)).toBe('nada')
})
it('nada a fazer entre status que nao envolvem pago', () => {
  expect(decidirSincronia('concluido', 'faturado', false)).toBe('nada')
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, `decidirSincronia` não existe.

- [ ] **Step 3: Implementar `decidirSincronia`**

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/financeiro-jobs.ts src/lib/__tests__/financeiro-jobs.test.ts
git commit -m "feat: decide quando criar ou remover o lancamento de um job"
```

---

### Task 4: Ligar o Kanban ao Financeiro

**Files:**
- Modify: `src/app/kanban/page.tsx` (funções `handleBulkMove` por volta da linha 256 e `onDragEnd` por volta da linha 271)
- Create: `src/lib/__tests__/resumo-lancamentos.test.ts`

**Interfaces:**
- Consumes: `montarLancamentoDoJob`, `decidirSincronia` (Tasks 2 e 3); `descreverFalha` de `@/lib/erros`.
- Produces: `export function resumirLancamentos(criados: number, total: number): string` em `src/lib/financeiro-jobs.ts`.

- [ ] **Step 1: Escrever o teste do resumo em lote**

```ts
it('conta apenas os que geraram lancamento', () => {
  expect(resumirLancamentos(1, 2)).toBe('1 de 2 jobs lançados no Financeiro')
})
it('fala no singular quando e um so', () => {
  expect(resumirLancamentos(1, 1)).toBe('Lançado no Financeiro')
})
it('avisa quando nenhum gerou lancamento', () => {
  expect(resumirLancamentos(0, 3)).toBe('Nenhum job gerou lançamento no Financeiro')
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, `resumirLancamentos` não existe.

- [ ] **Step 3: Implementar `resumirLancamentos`**

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Ligar nas duas funções de movimentação do Kanban**

Depois do `update` de status dar certo, para cada job movido: consultar `transactions` por `job_id` para saber se já há lançamento, chamar `decidirSincronia`, e então inserir (`montarLancamentoDoJob`) ou apagar. A falha do Financeiro **não** reverte a mudança de status: o status permanece e o usuário recebe um aviso de erro com `descreverFalha`. No arrasto individual, o aviso de sucesso nomeia o valor (`Lançado no Financeiro: R$ 120,00`); em lote, usa `resumirLancamentos`.

- [ ] **Step 6: Verificar que compila**

Run: `npx tsc --noEmit && npm test`
Expected: sem erros, testes passando.

- [ ] **Step 7: Commit**

```bash
git add src/app/kanban/page.tsx src/lib/financeiro-jobs.ts src/lib/__tests__/resumo-lancamentos.test.ts
git commit -m "feat: mover card para Pagos lanca a entrada no Financeiro"
```

---

### Task 5: Carga inicial dos jobs já pagos

**Files:**
- Create: `supabase-lancar-pagos-existentes.sql`

**Interfaces:**
- Consumes: nada do código; roda direto no SQL Editor.
- Produces: lançamentos para os jobs `pago` que ainda não têm transação.

- [ ] **Step 1: Escrever o script**

Insere em `transactions` uma linha por job com `status = 'pago'` que não tenha transação com aquele `job_id`. `amount` reproduz a regra de `calculateJobValue` (hora: `hours * hourly_rate`; fechado: `fixed_value`; pacote: conforme a função). `date` usa o último dia do mês de competência do job. `category = 'Jobs'`, `type = 'entrada'`, `description` = nome do job. Só insere quando o valor calculado for maior que zero.

Termina com uma consulta de conferência mostrando quantos jobs pagos existem, quantos têm lançamento e a soma.

- [ ] **Step 2: Rodar no SQL Editor do Supabase e conferir**

Expected: a conferência mostra 9 jobs pagos, 9 com lançamento, soma R$ 670,00.

- [ ] **Step 3: Commit**

```bash
git add supabase-lancar-pagos-existentes.sql
git commit -m "feat: script que lanca no Financeiro os jobs ja pagos"
```

---

### Task 6: Nome e numeração das alterações

**Files:**
- Create: `src/lib/alteracoes.ts`
- Create: `src/lib/__tests__/alteracoes.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function proximoNomeDeAlteracao(nomeDoOriginal: string, quantidadeExistente: number): string
  ```

- [ ] **Step 1: Escrever os testes que falham**

```ts
it('sugere ALT 1 para a primeira alteracao', () => {
  expect(proximoNomeDeAlteracao('Boleto Fevereiro', 0)).toBe('Boleto Fevereiro — ALT 1')
})
it('continua a numeracao', () => {
  expect(proximoNomeDeAlteracao('Boleto Fevereiro', 2)).toBe('Boleto Fevereiro — ALT 3')
})
it('nao acumula sufixo quando o original ja tem ALT no nome', () => {
  expect(proximoNomeDeAlteracao('Boleto Fevereiro — ALT 1', 1)).toBe('Boleto Fevereiro — ALT 2')
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL, `proximoNomeDeAlteracao` não existe.

- [ ] **Step 3: Implementar `proximoNomeDeAlteracao`**

Remove um sufixo ` — ALT <n>` existente antes de acrescentar o novo.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/alteracoes.ts src/lib/__tests__/alteracoes.test.ts
git commit -m "feat: nome e numeracao sugeridos para alteracoes"
```

---

### Task 7: Coluna `parent_job_id` e tipo

**Files:**
- Create: `supabase-alteracoes.sql`
- Modify: `src/types/database.ts` (interface `Job`, por volta da linha 12)

**Interfaces:**
- Produces: `Job.parent_job_id?: string | null`.

- [ ] **Step 1: Escrever o script de migração**

`alter table public.jobs add column if not exists parent_job_id uuid references public.jobs(id) on delete set null;` mais um índice em `parent_job_id`. Começa com uma consulta que mostra a constraint real de `status` e de `type` (o arquivo de schema do repositório está desatualizado). Termina com conferência de que a coluna existe.

- [ ] **Step 2: Rodar no SQL Editor do Supabase**

Expected: a conferência confirma a coluna e o índice.

- [ ] **Step 3: Acrescentar `parent_job_id?: string | null` em `Job`**

- [ ] **Step 4: Verificar que compila**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add supabase-alteracoes.sql src/types/database.ts
git commit -m "feat: coluna parent_job_id para ligar alteracao ao job original"
```

---

### Task 8: Criar alteração pelo card

**Files:**
- Modify: `src/app/kanban/page.tsx` (menu do card e formulário de job)

**Interfaces:**
- Consumes: `proximoNomeDeAlteracao` (Task 6); `Job.parent_job_id` (Task 7).
- Produces: nada para tasks seguintes.

- [ ] **Step 1: Acrescentar a opção "Cobrar alteração" ao menu do card**

Abre o formulário de novo job com `parent_job_id` = id do original, `client_id` e `clickup_url` herdados, `name` vindo de `proximoNomeDeAlteracao` (a quantidade existente sai de `jobs.filter(j => j.parent_job_id === original.id).length`), período = mês e ano atuais, status `concluido`. O original não é alterado.

- [ ] **Step 2: Exibir a identidade da alteração no card**

Card com `parent_job_id`: selo `ALT` e a linha `alteração de <nome do original>`. Card original com filhas: linha `↳ N alteração(ões) · + R$ X`, somando `calculateJobValue` das filhas.

- [ ] **Step 3: Verificar que compila e que o build passa**

Run: `npx tsc --noEmit && npm test && npx next build`
Expected: sem erros.

- [ ] **Step 4: Conferir na tela**

Criar uma alteração a partir de um job real, confirmar que aparece em Backlog com o selo, que o original mostra o resumo e que o valor do original não mudou.

- [ ] **Step 5: Commit**

```bash
git add src/app/kanban/page.tsx
git commit -m "feat: cobrar alteracao a partir do card do job"
```

---

### Task 9: Criar alteração pelo link do ClickUp

**Files:**
- Modify: `src/app/kanban/page.tsx` (`importByLink` por volta da linha 484 e a sincronização em lote por volta da linha 474)

**Interfaces:**
- Consumes: `proximoNomeDeAlteracao` (Task 6).

- [ ] **Step 1: Trocar o beco sem saída por uma oferta**

Em `importByLink`, quando a URL já existe: em vez de `toast('Este card já foi importado')`, abrir uma confirmação nomeando o job existente e oferecendo criar a alteração dele. Confirmando, segue o mesmo caminho da Task 8.

- [ ] **Step 2: Restringir a trava de duplicata aos originais**

Na sincronização em lote e em `importByLink`, a comparação de URLs já existentes passa a considerar apenas jobs sem `parent_job_id`. Importar o mesmo job como original duas vezes continua impossível.

- [ ] **Step 3: Verificar que compila e que o build passa**

Run: `npx tsc --noEmit && npm test && npx next build`
Expected: sem erros.

- [ ] **Step 4: Conferir na tela**

Colar o link de um card já importado e confirmar que a oferta aparece; conferir que a sincronização em lote não reoferece jobs já importados como originais.

- [ ] **Step 5: Commit**

```bash
git add src/app/kanban/page.tsx
git commit -m "feat: link ja importado passa a oferecer cobrar alteracao"
```

---

### Task 10: Alterações na fatura e nos Jobs

**Files:**
- Modify: `src/app/fatura/[token]/page.tsx` (listagem por volta da linha 133)
- Modify: `src/app/jobs/page.tsx`

**Interfaces:**
- Consumes: `Job.parent_job_id` (Task 7).

- [ ] **Step 1: Garantir a linha própria na fatura**

A alteração já entra como job na consulta da fatura; conferir que aparece como linha separada com seu link do ClickUp e que o total soma. Se a ordenação separar a alteração do original, ordenar para que a alteração venha logo abaixo do seu original.

- [ ] **Step 2: Exibir o selo `ALT` também na tela de Jobs**

Mesma identidade visual da Task 8.

- [ ] **Step 3: Verificar que compila e que o build passa**

Run: `npx tsc --noEmit && npm test && npx next build`
Expected: sem erros.

- [ ] **Step 4: Conferir a fatura publicada de um mês com alteração**

- [ ] **Step 5: Commit**

```bash
git add "src/app/fatura/[token]/page.tsx" src/app/jobs/page.tsx
git commit -m "feat: alteracao aparece como linha propria na fatura"
```

---

### Task 11: Publicar e verificar em produção

**Files:** nenhum.

- [ ] **Step 1: Rodar tudo**

Run: `npx tsc --noEmit && npm test && npx next build`
Expected: sem erros.

- [ ] **Step 2: Publicar**

```bash
git push origin main
```

- [ ] **Step 3: Conferir no site publicado**

Mover um card para Pagos e confirmar o aviso e a entrada nova no Financeiro; tirar o card de Pagos e confirmar que a entrada sai; criar uma alteração e confirmar o selo e a linha na fatura.
