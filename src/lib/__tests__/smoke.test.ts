import { describe, it, expect } from 'vitest'
import { formatCurrency } from '@/lib/utils'

describe('base de testes', () => {
  it('resolve o alias @/ e roda', () => {
    expect(formatCurrency(120)).toContain('120')
  })
})
