/**
 * Os avisos da lixeira e a contagem de dias. Sem banco e sem tela, para poder
 * ser testado sozinho — é texto que o usuário lê antes de uma exclusão, e
 * precisa dizer exatamente o tamanho do que está sendo excluído.
 */

const UM_DIA = 1000 * 60 * 60 * 24

/** Há quantos dias este item está na lixeira. */
export function diasNaLixeira(deletedAt: string, agora: Date): number {
  return Math.floor((agora.getTime() - new Date(deletedAt).getTime()) / UM_DIA)
}

/**
 * O aviso antes de excluir um cliente, dizendo quantos jobs vão junto.
 *
 * Antes, o banco apagava em cascata todos os jobs do cliente sem avisar: quem
 * clicava em excluir não tinha como saber o tamanho do estrago.
 */
export function textoDaExclusaoDeCliente(nome: string, quantidadeDeJobs: number): string {
  if (quantidadeDeJobs === 0) {
    return `Excluir o cliente ${nome}? Ele vai para a lixeira e dá para restaurar depois.`
  }
  const plural = quantidadeDeJobs === 1 ? '1 job ' : `${quantidadeDeJobs} jobs `
  return (
    `Excluir o cliente ${nome} manda junto ${plural}para a lixeira, ` +
    `com os valores e o histórico. Dá para restaurar tudo depois. Continuar?`
  )
}

/** O aviso antes de excluir um job. */
export function textoDaExclusaoDeJob(nome: string): string {
  return `Excluir o job ${nome}? Ele vai para a lixeira e dá para restaurar depois.`
}
