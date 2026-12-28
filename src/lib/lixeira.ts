/**
 * Lixeira.
 *
 * Excluir deixou de apagar. Grava `deleted_at` e some das telas; o dado
 * continua no banco até alguém mandar apagar de vez, item por item. Não existe
 * expurgo automático: nada sai do banco por tempo decorrido.
 */
import { supabase } from './supabase'
import { descreverFalha } from './erros'
import toast from 'react-hot-toast'

export { diasNaLixeira, textoDaExclusaoDeCliente, textoDaExclusaoDeJob } from './lixeira-textos'

/** Manda o job e os lançamentos dele para a lixeira. */
export async function enviarJobParaLixeira(jobId: string): Promise<boolean> {
  const agora = new Date().toISOString()
  const { error } = await supabase.from('jobs').update({ deleted_at: agora }).eq('id', jobId)
  if (error) {
    toast.error(descreverFalha('Não foi possível excluir o job', error))
    return false
  }
  const { error: erroLanc } = await supabase
    .from('transactions').update({ deleted_at: agora }).eq('job_id', jobId).is('deleted_at', null)
  if (erroLanc) {
    toast.error(descreverFalha('O job foi para a lixeira, mas o lançamento no Financeiro não', erroLanc))
    return false
  }
  return true
}

/** Manda o cliente e todos os jobs dele para a lixeira. */
export async function enviarClienteParaLixeira(clienteId: string): Promise<boolean> {
  const agora = new Date().toISOString()
  const { data: jobs, error: erroBusca } = await supabase
    .from('jobs').select('id').eq('client_id', clienteId).is('deleted_at', null)
  if (erroBusca) {
    toast.error(descreverFalha('Não foi possível ver os jobs deste cliente', erroBusca))
    return false
  }

  for (const j of jobs || []) {
    if (!(await enviarJobParaLixeira(j.id))) return false
  }

  const { error } = await supabase.from('clients').delete().eq('id', clienteId)
  if (error) {
    toast.error(descreverFalha('Não foi possível excluir o cliente', error))
    return false
  }
  return true
}

/** Tira o job da lixeira, com os lançamentos dele. */
export async function restaurarJob(jobId: string): Promise<boolean> {
  const { error } = await supabase.from('jobs').update({ deleted_at: null }).eq('id', jobId)
  if (error) {
    toast.error(descreverFalha('Não foi possível restaurar o job', error))
    return false
  }
  // Os lançamentos apagados de vez não voltam, e isso não impede a restauração.
  await supabase.from('transactions').update({ deleted_at: null }).eq('job_id', jobId)
  return true
}

/** Apaga o job de vez. Não tem volta. */
export async function apagarDeVez(jobId: string): Promise<boolean> {
  const { error } = await supabase.from('jobs').delete().eq('id', jobId)
  if (error) {
    toast.error(descreverFalha('Não foi possível apagar o job', error))
    return false
  }
  return true
}
