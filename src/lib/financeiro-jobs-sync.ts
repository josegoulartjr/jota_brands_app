'use client'

/**
 * A ponte entre o status de um job e o Financeiro.
 *
 * Mora fora das telas porque o app tem três controles de status igualmente
 * visíveis — arrastar o card, mover em lote e o seletor de status (no Kanban e
 * na tela de Jobs). Se cada tela tivesse a sua cópia desta lógica, bastaria
 * uma ficar para trás para o Financeiro voltar a divergir do quadro em
 * silêncio, que é exatamente o problema que este recurso existe para acabar.
 *
 * Nenhuma falha aqui reverte a mudança de status: o job fica onde o usuário o
 * deixou e o aviso diz o que aconteceu.
 */

import toast from 'react-hot-toast'
import { supabase } from '@/lib/supabase'
import { descreverFalha } from '@/lib/erros'
import { calculateJobValue, formatCurrency } from '@/lib/utils'
import {
  planejarSincronia,
  resumirLancamentos,
  valorFoiCorrigidoAMao,
  decidirAtualizacaoDeValor,
} from '@/lib/financeiro-jobs'
import type {
  JobParaLancamento,
  LancamentoGravado,
  MovimentoDeJob,
} from '@/lib/financeiro-jobs'

const CAMPOS = 'id, job_id, amount, date'

async function buscarLancamentos(jobIds: string[]) {
  const { data, error } = await supabase.from('transactions').select(CAMPOS).in('job_id', jobIds)
  return { lancamentos: (data ?? []) as LancamentoGravado[], error }
}

export interface ResultadoDaSincronia {
  criados: number
  removidos: number
  valorCriado: number
  erro: unknown
  /** O usuário foi perguntado sobre apagar uma correção manual e disse não. */
  cancelado: boolean
}

export async function sincronizarFinanceiro(
  movidos: MovimentoDeJob[],
  statusNovo: string
): Promise<ResultadoDaSincronia> {
  const vazio: ResultadoDaSincronia = {
    criados: 0, removidos: 0, valorCriado: 0, erro: null, cancelado: false,
  }
  const ids = movidos.map(m => m.job.id)
  if (!ids.length) return vazio

  const { lancamentos, error: erroConsulta } = await buscarLancamentos(ids)
  if (erroConsulta) return { ...vazio, erro: erroConsulta }

  const plano = planejarSincronia(movidos, statusNovo, lancamentos, new Date())

  // Apagar uma linha que o usuário corrigiu à mão é perder trabalho dele.
  const corrigidosAMao = plano.aRemover.filter(l => {
    const dono = movidos.find(m => m.job.id === l.job_id)
    return dono ? valorFoiCorrigidoAMao(l, dono.job) : false
  })
  if (corrigidosAMao.length) {
    const valores = corrigidosAMao.map(l => formatCurrency(l.amount)).join(', ')
    const seguir = confirm(
      `No Financeiro, ${corrigidosAMao.length === 1 ? 'este lançamento tem' : 'estes lançamentos têm'} ` +
      `valor diferente do que o job calcula (${valores}) — alguém corrigiu à mão.\n\n` +
      'Tirar o card de Pagos apaga essa correção. Quer apagar mesmo assim?'
    )
    if (!seguir) return { ...vazio, cancelado: true }
  }

  let erroInsercao: unknown = null
  if (plano.aInserir.length) {
    const { error } = await supabase.from('transactions').insert(plano.aInserir)
    erroInsercao = error
  }
  let erroRemocao: unknown = null
  if (plano.aRemover.length) {
    const { error } = await supabase
      .from('transactions').delete().in('id', plano.aRemover.map(l => l.id))
    erroRemocao = error
  }

  return {
    criados: erroInsercao ? 0 : plano.aInserir.length,
    removidos: erroRemocao ? 0 : plano.aRemover.length,
    valorCriado: erroInsercao ? 0 : plano.aInserir.reduce((soma, l) => soma + l.amount, 0),
    erro: erroInsercao ?? erroRemocao,
    cancelado: false,
  }
}

/** Sincroniza e avisa na tela. `individual` muda só o texto do aviso. */
export async function aplicarNoFinanceiro(
  movidos: MovimentoDeJob[],
  statusNovo: string,
  individual: boolean
): Promise<void> {
  const r = await sincronizarFinanceiro(movidos, statusNovo)
  if (r.cancelado) {
    toast('O lançamento no Financeiro foi mantido como estava')
    return
  }
  if (r.erro) {
    toast.error(descreverFalha(
      individual
        ? 'O job foi movido, mas o Financeiro não foi atualizado'
        : 'Os jobs foram movidos, mas o Financeiro não foi atualizado',
      r.erro
    ))
    return
  }
  if (r.criados > 0) {
    toast.success(individual
      ? `Lançado no Financeiro: ${formatCurrency(r.valorCriado)}`
      : resumirLancamentos(r.criados, movidos.length))
  } else if (statusNovo === 'pago') {
    toast(individual
      ? 'Nada a lançar no Financeiro: o job não tem valor ou já estava lançado'
      : resumirLancamentos(0, movidos.length))
  }
  if (r.removidos > 0) {
    toast.success(r.removidos === 1
      ? 'Lançamento removido do Financeiro'
      : `${r.removidos} lançamentos removidos do Financeiro`)
  }
}

/**
 * Valor do job já pago mudou: acerta o lançamento junto, para que a fatura do
 * cliente e o Financeiro não digam números diferentes para a mesma cobrança.
 */
export async function acertarValorNoFinanceiro(
  job: JobParaLancamento,
  valorAntigo: number
): Promise<void> {
  const valorNovo = calculateJobValue(job)
  const { lancamentos, error } = await buscarLancamentos([job.id])
  if (error) {
    toast.error(descreverFalha('O job foi salvo, mas não deu para conferir o Financeiro', error))
    return
  }
  const atualizacao = decidirAtualizacaoDeValor(valorAntigo, valorNovo, lancamentos[0])
  if (!atualizacao) return

  const { error: erroUpdate } = await supabase
    .from('transactions').update({ amount: atualizacao.amount }).eq('id', atualizacao.id)
  if (erroUpdate) {
    toast.error(descreverFalha('O job foi salvo, mas o lançamento no Financeiro não mudou', erroUpdate))
    return
  }
  toast.success(`Lançamento no Financeiro atualizado para ${formatCurrency(atualizacao.amount)}`)
}

/**
 * Antes de excluir um job: se ele tem lançamento, pergunta e devolve os ids
 * para apagar depois. `transactions.job_id` é ON DELETE SET NULL, então sem
 * isso a entrada ficaria órfã no Financeiro, somando dinheiro sem origem.
 */
export async function prepararExclusaoDeJob(
  jobId: string
): Promise<{ seguir: boolean; idsDeLancamentos: string[] }> {
  const { lancamentos, error } = await buscarLancamentos([jobId])
  if (error) {
    const seguir = confirm(
      descreverFalha('Não deu para conferir se este job tem lançamento no Financeiro', error) +
      '\n\nExcluir o job mesmo assim?'
    )
    return { seguir, idsDeLancamentos: [] }
  }
  if (!lancamentos.length) {
    return { seguir: confirm('Excluir este job?'), idsDeLancamentos: [] }
  }
  const total = lancamentos.reduce((soma, l) => soma + l.amount, 0)
  const seguir = confirm(
    `Este job tem ${lancamentos.length === 1 ? 'um lançamento' : `${lancamentos.length} lançamentos`} ` +
    `no Financeiro, somando ${formatCurrency(total)}.\n\n` +
    'Excluir o job apaga esse lançamento também. Continuar?'
  )
  return { seguir, idsDeLancamentos: lancamentos.map(l => l.id) }
}

/** Apaga os lançamentos de um job já excluído. Avisa, mas não trava a tela. */
export async function apagarLancamentos(ids: string[]): Promise<void> {
  if (!ids.length) return
  const { error } = await supabase.from('transactions').delete().in('id', ids)
  if (error) {
    toast.error(descreverFalha('O job foi excluído, mas o lançamento continua no Financeiro', error))
  }
}
