import { calculateJobValue } from '@/lib/utils'

/**
 * Regras do lançamento que um job gera no Financeiro.
 *
 * Mora aqui, fora das telas, para que a decisão sobre dinheiro seja testável
 * sem subir banco nem navegador.
 */

export interface LancamentoDeJob {
  description: string
  type: 'entrada'
  amount: number
  category: 'Jobs'
  date: string // YYYY-MM-DD
  client_id?: string
  job_id: string
}

export interface JobParaLancamento {
  id: string
  name: string
  client_id?: string
  type: string
  hours?: number | null
  hourly_rate: number
  fixed_value?: number | null
  pack_delivered?: number | null
  pack_total?: number | null
}

const CATEGORIA_DE_JOBS = 'Jobs'

function dataLocal(dia: Date): string {
  const ano = dia.getFullYear()
  const mes = String(dia.getMonth() + 1).padStart(2, '0')
  const diaDoMes = String(dia.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${diaDoMes}`
}

/**
 * Devolve o lançamento que o job deve gerar, ou `null` quando o job não tem
 * valor a cobrar. Um job sem valor nunca vira lançamento de R$ 0,00: isso
 * sujaria o Financeiro com entradas que não significam nada.
 */
export function montarLancamentoDoJob(
  job: JobParaLancamento,
  hoje: Date
): LancamentoDeJob | null {
  const valor = calculateJobValue(job)
  if (!(valor > 0)) return null

  return {
    description: job.name,
    type: 'entrada',
    amount: valor,
    category: CATEGORIA_DE_JOBS,
    date: dataLocal(hoje),
    client_id: job.client_id,
    job_id: job.id,
  }
}

export type Sincronia = 'criar' | 'remover' | 'nada'

const STATUS_PAGO = 'pago'

/**
 * Decide o que fazer com o lançamento de um job quando o status muda.
 *
 * `jaTemLancamento` é o guarda de duplicata: enquanto existir lançamento para
 * aquele job, entrar em Pagos de novo não cria um segundo. Entrar em Pagos sem
 * lançamento sempre cria — assim, se a inserção falhou antes, mover o card
 * conserta sozinho.
 */
export function decidirSincronia(
  statusAnterior: string,
  statusNovo: string,
  jaTemLancamento: boolean
): Sincronia {
  if (statusNovo === STATUS_PAGO) {
    return jaTemLancamento ? 'nada' : 'criar'
  }
  if (statusAnterior === STATUS_PAGO && jaTemLancamento) {
    return 'remover'
  }
  return 'nada'
}

/**
 * Aviso de tela para uma movimentação: quantos dos jobs movidos viraram
 * lançamento. Em lote, o número é o que de fato entrou no Financeiro — jobs
 * sem valor e jobs que já tinham lançamento não contam.
 */
export function resumirLancamentos(criados: number, total: number): string {
  if (criados === 0) return 'Nenhum job gerou lançamento no Financeiro'
  if (total === 1) return 'Lançado no Financeiro'
  return `${criados} de ${total} jobs lançados no Financeiro`
}

/** Uma linha de `transactions` já gravada, no mínimo que a sincronia precisa. */
export interface LancamentoGravado {
  id: string
  job_id: string | null
  amount: number
  date: string
}

export interface MovimentoDeJob {
  job: JobParaLancamento
  statusAnterior: string
}

export interface PlanoDeSincronia {
  aInserir: LancamentoDeJob[]
  aRemover: LancamentoGravado[]
}

/**
 * O que precisa acontecer no Financeiro para uma mudança de status.
 *
 * Função pura: recebe os lançamentos que já existem e devolve o que inserir e
 * o que remover. Quem grava é quem chama. Lançamentos sem `job_id` (os que o
 * usuário digitou à mão) nunca são tocados.
 */
export function planejarSincronia(
  movidos: MovimentoDeJob[],
  statusNovo: string,
  lancamentosExistentes: LancamentoGravado[],
  hoje: Date
): PlanoDeSincronia {
  const porJob = new Map<string, LancamentoGravado[]>()
  for (const lancamento of lancamentosExistentes) {
    if (!lancamento.job_id) continue
    porJob.set(lancamento.job_id, [...(porJob.get(lancamento.job_id) ?? []), lancamento])
  }

  const aInserir: LancamentoDeJob[] = []
  const aRemover: LancamentoGravado[] = []

  for (const { job, statusAnterior } of movidos) {
    const doJob = porJob.get(job.id) ?? []
    const acao = decidirSincronia(statusAnterior, statusNovo, doJob.length > 0)
    if (acao === 'criar') {
      const lancamento = montarLancamentoDoJob(job, hoje)
      if (lancamento) aInserir.push(lancamento)
    } else if (acao === 'remover') {
      aRemover.push(...doJob)
    }
  }

  return { aInserir, aRemover }
}

/**
 * O lançamento tem valor diferente do que o job calcula?
 *
 * O usuário pode corrigir o valor recebido no Financeiro sem tocar no card
 * (recebeu menos, houve desconto). Antes de apagar uma linha assim, vale
 * perguntar: apagar sem avisar seria perder uma correção feita à mão.
 */
export function valorFoiCorrigidoAMao(
  lancamento: LancamentoGravado,
  job: JobParaLancamento
): boolean {
  return Math.abs(lancamento.amount - calculateJobValue(job)) > 0.005
}

/**
 * Quando o valor de um job já pago muda, o lançamento tem de mudar junto —
 * senão a fatura do cliente e o Financeiro passam a dizer números diferentes
 * para a mesma cobrança.
 */
export function decidirAtualizacaoDeValor(
  valorAntigo: number,
  valorNovo: number,
  lancamento: LancamentoGravado | undefined
): { id: string; amount: number } | null {
  if (!lancamento) return null
  if (!(valorNovo > 0)) return null
  if (Math.abs(valorNovo - valorAntigo) <= 0.005) return null
  return { id: lancamento.id, amount: valorNovo }
}
