import { describe, it, expect } from 'vitest'
import { montarLancamentoDoJob } from '@/lib/financeiro-jobs'

const base = { id: 'j1', name: 'Boleto Fevereiro', client_id: 'c1', type: 'hora', hours: 1, hourly_rate: 120 }
const hoje = new Date('2026-12-28T10:00:00Z')

describe('montarLancamentoDoJob', () => {
  it('monta o lancamento com valor, cliente e data de hoje', () => {
    const l = montarLancamentoDoJob(base, hoje)
    expect(l).toEqual({
      description: 'Boleto Fevereiro', type: 'entrada', amount: 120,
      category: 'Jobs', date: '2026-12-28', client_id: 'c1', job_id: 'j1',
    })
  })

  it('devolve null quando o job nao tem valor', () => {
    expect(montarLancamentoDoJob({ ...base, hours: null, hourly_rate: 120 }, hoje)).toBeNull()
  })

  it('aceita job sem cliente', () => {
    const l = montarLancamentoDoJob({ ...base, client_id: undefined }, hoje)
    expect(l?.client_id).toBeUndefined()
    expect(l?.amount).toBe(120)
  })

  it('usa o valor fechado quando o job e do tipo fechado', () => {
    const l = montarLancamentoDoJob({ ...base, type: 'fechado', hours: null, fixed_value: 300 }, hoje)
    expect(l?.amount).toBe(300)
  })
})
