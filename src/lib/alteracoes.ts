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
