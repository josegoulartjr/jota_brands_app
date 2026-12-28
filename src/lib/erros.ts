/**
 * Tradutor de falhas para linguagem que diz o que aconteceu.
 *
 * O app mostrava "Erro ao salvar" e "Erro ao excluir" para qualquer problema.
 * Um banco fora do ar, uma sessao expirada e um registro duplicado apareciam
 * iguais na tela, e nao havia como saber o que fazer. Cada causa agora tem
 * sua frase, e o detalhe tecnico aparece no fim quando nao e uma das
 * conhecidas.
 */

type Falha =
  | { message?: string; code?: string; name?: string }
  | Error
  | null
  | undefined

const SEM_REDE = ['failed to fetch', 'networkerror', 'load failed', 'fetch failed']

export function descreverFalha(acao: string, falha: Falha): string {
  if (!falha) return `${acao}.`

  const bruto = 'message' in falha && falha.message ? falha.message : ''
  const texto = bruto.toLowerCase()
  const codigo = 'code' in falha && falha.code ? falha.code : ''

  if (SEM_REDE.some((t) => texto.includes(t))) {
    return `${acao}: não foi possível falar com o servidor. O banco de dados pode estar fora do ar.`
  }

  if (codigo === '23503') {
    return `${acao}: existem outros registros ligados a este item.`
  }

  if (codigo === '23505') {
    return `${acao}: já existe um registro com esses dados.`
  }

  if (codigo === '42501' || texto.includes('row-level security') || texto.includes('permission denied')) {
    return `${acao}: sem permissão para esta operação.`
  }

  if (codigo === 'PGRST301' || texto.includes('jwt')) {
    return `${acao}: sua sessão expirou. Entre novamente.`
  }

  return bruto.trim() ? `${acao}: ${bruto.trim()}` : `${acao}.`
}

/**
 * Mesma ideia para blocos try/catch, onde a falha pode ser qualquer coisa.
 */
export function descreverErroInesperado(acao: string, erro: unknown): string {
  if (erro instanceof Error) return descreverFalha(acao, erro)
  return `${acao}: ${String(erro)}`
}
