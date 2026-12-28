import { describe, it, expect } from 'vitest'
import { proximoNomeDeAlteracao } from '@/lib/alteracoes'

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
