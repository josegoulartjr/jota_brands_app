/**
 * Alterações: cobranças que vêm depois do job fechado, quando o escopo muda.
 *
 * Uma alteração é um job comum com `parent_job_id` apontando para o original.
 * O nome é apenas uma sugestão — o usuário pode trocar antes de salvar.
 */

const SUFIXO_DE_ALTERACAO = /(\s*—\s*ALT\s*\d+)+\s*$/i

/** Tira o sufixo "— ALT n" do fim do nome, sem mexer no resto. */
export function nomeBaseDoJob(nome: string): string {
  return nome.replace(SUFIXO_DE_ALTERACAO, '').trim()
}

/**
 * Nome sugerido para a próxima alteração de um job.
 *
 * `quantidadeExistente` é quantas alterações aquele original já tem. O sufixo
 * nunca se acumula: a alteração de uma alteração continua pendurada no mesmo
 * original e recebe o próximo número dele.
 */
export function proximoNomeDeAlteracao(
  nomeDoOriginal: string,
  quantidadeExistente: number
): string {
  const base = nomeBaseDoJob(nomeDoOriginal)
  return `${base} — ALT ${quantidadeExistente + 1}`
}

/**
 * Põe cada alteração logo abaixo do seu job original, preservando a ordem
 * original da lista no resto.
 *
 * Na fatura, o cliente precisa ver a cobrança extra junto do job a que ela se
 * refere — e não solta no fim, só porque foi criada depois. Uma alteração cujo
 * original não está na lista (outro mês, por exemplo) fica onde estava.
 */
export function ordenarComAlteracoes<T extends { id: string; parent_job_id?: string | null }>(
  lista: T[]
): T[] {
  const idsNaLista = new Set(lista.map((item) => item.id))
  const filhasPorPai = new Map<string, T[]>()

  for (const item of lista) {
    const pai = item.parent_job_id
    if (pai && idsNaLista.has(pai)) {
      filhasPorPai.set(pai, [...(filhasPorPai.get(pai) ?? []), item])
    }
  }

  const ordenada: T[] = []
  for (const item of lista) {
    const pai = item.parent_job_id
    if (pai && idsNaLista.has(pai)) continue // entra junto do original
    ordenada.push(item)
    for (const filha of filhasPorPai.get(item.id) ?? []) {
      ordenada.push(filha)
    }
  }
  return ordenada
}
