import { describe, it, expect } from 'vitest'
import { ordenarColuna, moverNaLista, posicoesAlteradas, lerModos } from '@/lib/kanban-ordem'

const card = (id: string, name: string, dia: number, kanban_position: number | null = null) => ({
  id,
  name,
  created_at: `2026-12-${String(dia).padStart(2, '0')}T12:00:00Z`,
  kanban_position,
})

const ids = (lista: { id: string }[]) => lista.map((c) => c.id)

describe('ordenarColuna', () => {
  const lista = [card('a', 'Boleto 10', 1, 2), card('b', 'adesivo', 3, 0), card('c', 'Boleto 2', 2, 1)]

  it('respeita a posição escolhida no modo livre', () => {
    expect(ids(ordenarColuna(lista, 'manual'))).toEqual(['b', 'c', 'a'])
  })

  it('põe cards ainda sem posição no topo, do mais novo para o mais antigo', () => {
    const comNovos = [...lista, card('d', 'x', 4), card('e', 'y', 5)]
    expect(ids(ordenarColuna(comNovos, 'manual'))).toEqual(['e', 'd', 'b', 'c', 'a'])
  })

  it('ordena por nome sem diferenciar maiúsculas e lendo números', () => {
    expect(ids(ordenarColuna(lista, 'nome'))).toEqual(['b', 'c', 'a'])
  })

  it('ordena por data de adição nos dois sentidos', () => {
    expect(ids(ordenarColuna(lista, 'recentes'))).toEqual(['b', 'c', 'a'])
    expect(ids(ordenarColuna(lista, 'antigos'))).toEqual(['a', 'c', 'b'])
  })

  it('não altera a lista recebida', () => {
    ordenarColuna(lista, 'antigos')
    expect(ids(lista)).toEqual(['a', 'b', 'c'])
  })
})

describe('moverNaLista', () => {
  const lista = [card('a', 'a', 1), card('b', 'b', 2), card('c', 'c', 3)]

  it('leva um card do meio para o topo', () => {
    expect(ids(moverNaLista(lista, lista[1], 0))).toEqual(['b', 'a', 'c'])
  })

  it('leva um card para o fim', () => {
    expect(ids(moverNaLista(lista, lista[0], 2))).toEqual(['b', 'c', 'a'])
  })

  it('insere um card vindo de outra coluna no ponto em que foi solto', () => {
    expect(ids(moverNaLista(lista, card('z', 'z', 4), 1))).toEqual(['a', 'z', 'b', 'c'])
  })
})

describe('posicoesAlteradas', () => {
  it('numera de cima para baixo e devolve só o que mudou', () => {
    const lista = [card('a', 'a', 1, 0), card('b', 'b', 2, 5), card('c', 'c', 3)]
    expect(posicoesAlteradas(lista)).toEqual([
      { id: 'b', kanban_position: 1 },
      { id: 'c', kanban_position: 2 },
    ])
  })
})

describe('lerModos', () => {
  it('usa o modo livre quando não há nada salvo ou o texto é inválido', () => {
    const livre = { backlog: 'manual', faturados: 'manual', pagos: 'manual' }
    expect(lerModos(null)).toEqual(livre)
    expect(lerModos('{quebrado')).toEqual(livre)
    expect(lerModos('null')).toEqual(livre)
  })

  it('recupera o modo salvo e descarta valor desconhecido', () => {
    expect(lerModos('{"backlog":"nome","pagos":"outro"}')).toEqual({
      backlog: 'nome', faturados: 'manual', pagos: 'manual',
    })
  })
})
