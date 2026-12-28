import { describe, it, expect } from 'vitest'
import { montarRetrato, nomeDoArquivo, resumirRetrato, type TabelasDoRetrato } from '../backup'

const tabelas = (over: Partial<TabelasDoRetrato> = {}): TabelasDoRetrato => ({
  clients: [{ id: 'c1' }],
  jobs: [{ id: 'j1' }, { id: 'j2' }],
  pack_items: [],
  transactions: [{ id: 't1' }],
  invoices: [],
  job_comments: [],
  ...over,
})

describe('montarRetrato', () => {
  it('conta jobs, clientes e lançamentos', () => {
    const r = montarRetrato(tabelas(), new Date('2026-12-28T12:00:00'))
    expect(r.total_jobs).toBe(2)
    expect(r.total_clientes).toBe(1)
    expect(r.total_lancamentos).toBe(1)
  })

  it('leva o conteúdo inteiro junto, não só a contagem', () => {
    const r = montarRetrato(tabelas(), new Date('2026-12-28T12:00:00'))
    expect(r.conteudo.jobs).toHaveLength(2)
    expect(r.conteudo.clients).toEqual([{ id: 'c1' }])
  })

  it('guarda também o que está na lixeira', () => {
    const r = montarRetrato(tabelas({ jobs: [{ id: 'j1', deleted_at: '2026-12-01' }] }), new Date())
    expect(r.conteudo.jobs).toEqual([{ id: 'j1', deleted_at: '2026-12-01' }])
  })

  it('funciona com o banco vazio', () => {
    const r = montarRetrato(
      { clients: [], jobs: [], pack_items: [], transactions: [], invoices: [], job_comments: [] },
      new Date()
    )
    expect(r.total_jobs).toBe(0)
  })
})

describe('nomeDoArquivo', () => {
  it('usa a data do dia, com zero à esquerda', () => {
    expect(nomeDoArquivo(new Date(2026, 0, 5))).toBe('jota-brands-backup-2026-01-05.json')
  })
})

describe('resumirRetrato', () => {
  it('diz o que entrou na cópia', () => {
    const r = montarRetrato(tabelas(), new Date())
    expect(resumirRetrato(r)).toBe('2 jobs, 1 clientes e 1 lançamentos')
  })
})
