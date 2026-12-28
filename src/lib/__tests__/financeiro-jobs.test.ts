import { describe, it, expect } from 'vitest'
import {
  montarLancamentoDoJob,
  decidirSincronia,
  planejarSincronia,
  valorFoiCorrigidoAMao,
  decidirAtualizacaoDeValor,
} from '@/lib/financeiro-jobs'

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

describe('decidirSincronia', () => {
  it('cria quando entra em pago sem lancamento', () => {
    expect(decidirSincronia('faturado', 'pago', false)).toBe('criar')
  })
  it('nao cria de novo quando ja existe lancamento', () => {
    expect(decidirSincronia('faturado', 'pago', true)).toBe('nada')
  })
  it('remove quando sai de pago tendo lancamento', () => {
    expect(decidirSincronia('pago', 'faturado', true)).toBe('remover')
  })
  it('nada a fazer ao sair de pago sem lancamento', () => {
    expect(decidirSincronia('pago', 'faturado', false)).toBe('nada')
  })
  it('nada a fazer entre status que nao envolvem pago', () => {
    expect(decidirSincronia('concluido', 'faturado', false)).toBe('nada')
  })
})

const pago = (id: string, amount: number, jobId: string | null = id) => ({
  id: `t-${id}`, job_id: jobId, amount, date: '2026-10-01',
})

describe('planejarSincronia', () => {
  const a = { ...base, id: 'a', name: 'Job A' }
  const b = { ...base, id: 'b', name: 'Job B' }

  it('em lote, so insere para quem ainda nao tem lancamento', () => {
    const plano = planejarSincronia(
      [{ job: a, statusAnterior: 'faturado' }, { job: b, statusAnterior: 'faturado' }],
      'pago',
      [pago('a', 120, 'a')],
      hoje
    )
    expect(plano.aInserir.map(l => l.job_id)).toEqual(['b'])
    expect(plano.aRemover).toEqual([])
  })

  it('ao sair de pago, remove os lancamentos daquele job', () => {
    const plano = planejarSincronia(
      [{ job: a, statusAnterior: 'pago' }],
      'faturado',
      [pago('a', 120, 'a')],
      hoje
    )
    expect(plano.aInserir).toEqual([])
    expect(plano.aRemover.map(l => l.id)).toEqual(['t-a'])
  })

  it('ignora lancamentos sem job_id', () => {
    const plano = planejarSincronia(
      [{ job: a, statusAnterior: 'faturado' }],
      'pago',
      [pago('manual', 590, null)],
      hoje
    )
    expect(plano.aInserir.map(l => l.job_id)).toEqual(['a'])
  })

  it('job sem valor nao entra no plano', () => {
    const plano = planejarSincronia(
      [{ job: { ...a, hours: null }, statusAnterior: 'faturado' }],
      'pago',
      [],
      hoje
    )
    expect(plano.aInserir).toEqual([])
  })
})

describe('valorFoiCorrigidoAMao', () => {
  it('reconhece lancamento com valor diferente do que o job calcula', () => {
    expect(valorFoiCorrigidoAMao(pago('a', 100, 'a'), base)).toBe(true)
  })
  it('nao acusa quando o valor bate', () => {
    expect(valorFoiCorrigidoAMao(pago('a', 120, 'a'), base)).toBe(false)
  })
})

describe('decidirAtualizacaoDeValor', () => {
  it('atualiza o lancamento quando o valor do job mudou', () => {
    expect(decidirAtualizacaoDeValor(120, 300, pago('a', 120, 'a'))).toEqual({ id: 't-a', amount: 300 })
  })
  it('nao mexe quando o valor nao mudou', () => {
    expect(decidirAtualizacaoDeValor(120, 120, pago('a', 120, 'a'))).toBeNull()
  })
  it('nao mexe quando nao ha lancamento', () => {
    expect(decidirAtualizacaoDeValor(120, 300, undefined)).toBeNull()
  })
  it('nao cria lancamento de valor zero', () => {
    expect(decidirAtualizacaoDeValor(120, 0, pago('a', 120, 'a'))).toBeNull()
  })
})
