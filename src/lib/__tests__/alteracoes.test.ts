import { describe, it, expect } from 'vitest'
import { proximoNomeDeAlteracao, ordenarComAlteracoes } from '@/lib/alteracoes'

describe('proximoNomeDeAlteracao', () => {
  it('sugere ALT 1 para a primeira alteracao', () => {
    expect(proximoNomeDeAlteracao('Boleto Fevereiro', 0)).toBe('Boleto Fevereiro — ALT 1')
  })
  it('continua a numeracao', () => {
    expect(proximoNomeDeAlteracao('Boleto Fevereiro', 2)).toBe('Boleto Fevereiro — ALT 3')
  })
  it('nao acumula sufixo quando o original ja tem ALT no nome', () => {
    expect(proximoNomeDeAlteracao('Boleto Fevereiro — ALT 1', 1)).toBe('Boleto Fevereiro — ALT 2')
  })
})

describe('ordenarComAlteracoes', () => {
  const j = (id: string, parent?: string) => ({ id, parent_job_id: parent ?? null })

  it('coloca cada alteracao logo abaixo do seu original', () => {
    const lista = [j('a'), j('b'), j('a1', 'a')]
    expect(ordenarComAlteracoes(lista).map(x => x.id)).toEqual(['a', 'a1', 'b'])
  })

  it('mantem a ordem das alteracoes entre si', () => {
    const lista = [j('a'), j('a2', 'a'), j('a1', 'a')]
    expect(ordenarComAlteracoes(lista).map(x => x.id)).toEqual(['a', 'a2', 'a1'])
  })

  it('mantem a alteracao cujo original nao esta na lista', () => {
    const lista = [j('b'), j('x1', 'fora-da-lista')]
    expect(ordenarComAlteracoes(lista).map(x => x.id)).toEqual(['b', 'x1'])
  })

  it('nao perde nem duplica nenhum item', () => {
    const lista = [j('a'), j('a1', 'a'), j('b'), j('b1', 'b'), j('c')]
    expect(ordenarComAlteracoes(lista)).toHaveLength(5)
  })
})
