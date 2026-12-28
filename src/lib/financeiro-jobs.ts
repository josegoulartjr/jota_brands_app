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
