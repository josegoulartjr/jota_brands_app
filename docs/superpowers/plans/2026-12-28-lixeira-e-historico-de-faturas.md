# Lixeira e Histórico de Faturas — Plano de Implementação

**Goal:** Nada que o usuário exclui sai do banco sem ele mandar, e toda fatura gerada vira um documento que não muda mais, visível numa tela de histórico com filtros.

**Architecture:** Exclusão vira `deleted_at` em `jobs` e `transactions`; todas as consultas passam a filtrar. A fatura ganha `snapshot jsonb` + `total`, montado por função pura testada em `src/lib/fatura-snapshot.ts`. Duas telas novas: `/lixeira` e `/faturas`.

**Tech Stack:** Next.js 15, Supabase, TypeScript, Tailwind, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-lixeira-e-historico-de-faturas-design.md`

## Global Constraints

- Nenhum expurgo automático. Nada sai do banco por tempo decorrido.
- Erros com `descreverFalha` / `descreverErroInesperado`. Nunca "Erro ao salvar".
- Links de fatura já enviados não podem quebrar: fatura sem snapshot continua renderizando ao vivo.
- Textos em português com acentuação correta.
- Scripts SQL na raiz, padrão `supabase-<assunto>.sql`, com conferência ao final.

## Review Focus

1. Job na lixeira não pode continuar somando no Financeiro nem na fatura nova.
2. Restaurar um job cujo lançamento foi apagado de vez não pode quebrar.
3. Fatura antiga (sem snapshot) tem que continuar abrindo.
4. Gerar fatura duas vezes sem mudança nenhuma não pode criar duas versões.
5. Job excluído e restaurado não pode voltar com status trocado nem perder o vínculo com o lançamento.

---

### Task 1: Migração do banco

**Files:** Create: `supabase-lixeira-e-faturas.sql`

- [ ] **Step 1:** Escrever o script: `jobs.deleted_at`, `transactions.deleted_at`, `invoices.snapshot jsonb`, `invoices.total numeric`, `invoices.substituida_por uuid`, índices parciais em `deleted_at is null`. Conferência ao final.
- [ ] **Step 2:** Rodar no SQL Editor. Expected: conferência confirma as 5 colunas.
- [ ] **Step 3:** Commit.

### Task 2: Tipos

**Files:** Modify: `src/types/database.ts`

- [ ] **Step 1:** `deleted_at?: string | null` em `Job` e `Transaction`; `Invoice` com `snapshot`, `total`, `substituida_por`.
- [ ] **Step 2:** `npx tsc --noEmit`. Expected: 0 erros.
- [ ] **Step 3:** Commit.

### Task 3: Montagem do snapshot da fatura

**Files:** Create: `src/lib/fatura-snapshot.ts`, `src/lib/__tests__/fatura-snapshot.test.ts`

**Produces:**
```ts
export interface LinhaDaFatura { job_id: string; name: string; client_name?: string; client_color?: string; type: string; value: number; clickup_url?: string | null; pack_items: { title?: string | null; url: string }[] }
export interface SnapshotDaFatura { linhas: LinhaDaFatura[]; total: number; gerado_em: string }
export function montarSnapshotDaFatura(jobs: JobDaFatura[], agora: Date): SnapshotDaFatura
export function snapshotsIguais(a: SnapshotDaFatura | null, b: SnapshotDaFatura): boolean
```

- [ ] **Step 1:** Testes que falham: monta linha com valor de `calculateJobValue`; soma o total; ordena com `ordenarComAlteracoes`; `snapshotsIguais` ignora `gerado_em` e compara linhas e total.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit.

### Task 4: Exclusão vira lixeira

**Files:** Create: `src/lib/lixeira.ts`; Modify: `src/app/kanban/page.tsx`, `src/app/jobs/page.tsx`, `src/lib/financeiro-jobs-sync.ts`

- [ ] **Step 1:** `enviarJobParaLixeira(jobId)` grava `deleted_at` no job e nos lançamentos dele; `restaurarJob(jobId)` limpa os dois; `apagarDeVez(jobId)` apaga mesmo.
- [ ] **Step 2:** Trocar os dois `handleDelete` para a lixeira, com confirmação que diz que dá para restaurar.
- [ ] **Step 3:** Toda consulta de `jobs` e `transactions` ganha `.is('deleted_at', null)`: kanban, jobs, financeiro, relatorio, fatura, e `financeiro-jobs-sync`.
- [ ] **Step 4:** `npx tsc --noEmit && npm test`. Expected: 0 erros.
- [ ] **Step 5:** Commit.

### Task 5: Tela da Lixeira

**Files:** Create: `src/app/lixeira/page.tsx`; Modify: a navegação

- [ ] **Step 1:** Lista o que foi excluído: nome, cliente, valor, competência, quando foi excluído. Botões **Restaurar** e **Apagar definitivamente** (confirmação dizendo que não tem volta).
- [ ] **Step 2:** `npx tsc --noEmit && npm test && npx next build`. Expected: 0 erros.
- [ ] **Step 3:** Commit.

### Task 6: A fatura congela ao ser gerada

**Files:** Modify: `src/app/relatorio/page.tsx` (`obterFatura`), `src/app/fatura/[token]/page.tsx`

- [ ] **Step 1:** `obterFatura` monta o snapshot dos jobs do período, compara com a última fatura daquela seleção: igual devolve a mesma; diferente cria uma nova e marca a anterior com `substituida_por`.
- [ ] **Step 2:** A página da fatura renderiza do snapshot quando existe; sem snapshot, continua ao vivo.
- [ ] **Step 3:** `npx tsc --noEmit && npm test && npx next build`. Expected: 0 erros.
- [ ] **Step 4:** Commit.

### Task 7: Histórico de Faturas

**Files:** Create: `src/app/faturas/page.tsx`; Modify: a navegação

- [ ] **Step 1:** Lista só faturas com snapshot: competência, cliente(s), data de geração, total, nº de jobs, abrir/copiar link, selo "substituída" quando houver.
- [ ] **Step 2:** Filtros: cliente, competência (mês/ano), data de geração (intervalo).
- [ ] **Step 3:** `npx tsc --noEmit && npm test && npx next build`. Expected: 0 erros.
- [ ] **Step 4:** Commit.

### Task 8: Publicar e conferir

- [ ] **Step 1:** `npx tsc --noEmit && npm test && npx next build`.
- [ ] **Step 2:** `git push origin main`.
- [ ] **Step 3:** Conferir no ar: excluir e restaurar um job; gerar uma fatura e ver no Histórico; abrir um link antigo de fatura.
