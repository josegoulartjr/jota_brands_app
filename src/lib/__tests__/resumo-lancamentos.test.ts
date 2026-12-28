import { describe, it, expect } from 'vitest'
import { resumirLancamentos } from '@/lib/financeiro-jobs'

describe('resumirLancamentos', () => {
  it('conta apenas os que geraram lancamento', () => {
    expect(resumirLancamentos(1, 2)).toBe('1 de 2 jobs lançados no Financeiro')
  })
  it('fala no singular quando e um so', () => {
    expect(resumirLancamentos(1, 1)).toBe('Lançado no Financeiro')
  })
  it('avisa quando nenhum gerou lancamento', () => {
    expect(resumirLancamentos(0, 3)).toBe('Nenhum job gerou lançamento no Financeiro')
  })
})
