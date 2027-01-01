/**
 * Ordem dos cards no Kanban.
 *
 * No modo livre vale `kanban_position`, gravada a cada arrasto. Os outros modos
 * só mudam o que aparece na tela e não mexem na ordem salva.
 */

export const MODOS_DE_ORDEM = [
  { valor: 'manual', rotulo: 'Livre (arrastar)' },
  { valor: 'nome', rotulo: 'Nome (A–Z)' },
  { valor: 'recentes', rotulo: 'Adicionados: mais novos' },
  { valor: 'antigos', rotulo: 'Adicionados: mais antigos' },
] as const

export type ModoDeOrdem = (typeof MODOS_DE_ORDEM)[number]['valor']

export interface ModosPorColuna {
  backlog: ModoDeOrdem
  faturados: ModoDeOrdem
  pagos: ModoDeOrdem
}

interface Ordenavel {
  id: string
  name: string
  created_at: string
  kanban_position?: number | null
}

/** Enquanto o SQL de supabase-kanban-ordem.sql não roda, a coluna não existe. */
export const temPosicao = (card: { kanban_position?: number | null }) =>
  card.kanban_position !== undefined

/** Campo a gravar junto de uma troca de status, para o card chegar no topo. */
export const chegadaNaColuna = (card: { kanban_position?: number | null }) =>
  temPosicao(card) ? { kanban_position: null } : {}

const maisNovoPrimeiro = (a: Ordenavel, b: Ordenavel) => b.created_at.localeCompare(a.created_at)

// Card sem posição acabou de chegar na coluna: fica no topo até ser arrastado.
function porPosicao(a: Ordenavel, b: Ordenavel): number {
  const posA = a.kanban_position ?? -1
  const posB = b.kanban_position ?? -1
  return posA - posB || maisNovoPrimeiro(a, b)
}

const COMPARADORES: Record<ModoDeOrdem, (a: Ordenavel, b: Ordenavel) => number> = {
  manual: porPosicao,
  nome: (a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' }),
  recentes: maisNovoPrimeiro,
  antigos: (a, b) => maisNovoPrimeiro(b, a),
}

export function ordenarColuna<T extends Ordenavel>(lista: readonly T[], modo: ModoDeOrdem): T[] {
  return [...lista].sort(COMPARADORES[modo])
}

/** Devolve a coluna como ela deve ficar depois de soltar `card` em `destino`. */
export function moverNaLista<T extends { id: string }>(
  visivel: readonly T[],
  card: T,
  destino: number
): T[] {
  const semOCard = visivel.filter((item) => item.id !== card.id)
  return [...semOCard.slice(0, destino), card, ...semOCard.slice(destino)]
}

/** Numera de cima para baixo e devolve apenas o que precisa ser gravado. */
export function posicoesAlteradas(
  ordenada: readonly Pick<Ordenavel, 'id' | 'kanban_position'>[]
): { id: string; kanban_position: number }[] {
  return ordenada.flatMap((item, indice) =>
    item.kanban_position === indice ? [] : [{ id: item.id, kanban_position: indice }]
  )
}

/** Lê o modo escolhido em cada coluna, tolerando texto ausente ou estragado. */
export function lerModos(salvo: string | null): ModosPorColuna {
  let dados: Partial<Record<keyof ModosPorColuna, unknown>> = {}
  try {
    dados = JSON.parse(salvo ?? '{}') ?? {}
  } catch {
    // Preferência ilegível não é erro para o usuário: volta ao modo livre.
  }
  const valido = (valor: unknown): ModoDeOrdem =>
    MODOS_DE_ORDEM.find((modo) => modo.valor === valor)?.valor ?? 'manual'
  return {
    backlog: valido(dados.backlog),
    faturados: valido(dados.faturados),
    pagos: valido(dados.pagos),
  }
}
