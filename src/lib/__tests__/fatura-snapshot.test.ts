import { describe, it, expect } from 'vitest'
import { montarSnapshotDaFatura, snapshotsIguais, type JobDaFatura } from '../fatura-snapshot'

const job = (over: Partial<JobDaFatura> = {}): JobDaFatura => ({
  id: 'j1',
  name: 'ARTE BETONEIRA',
  type: 'hora',
  hours: 3,
  hourly_rate: 20,
  client: { name: 'HMIX', color: '#fff' },
  ...over,
})

describe('montarSnapshotDaFatura', () => {
  it('guarda o nome, o cliente e o valor de cada job', () => {
    const s = montarSnapshotDaFatura([job()], new Date('2026-12-28T10:00:00'))
    expect(s.linhas).toHaveLength(1)
    expect(s.linhas[0].name).toBe('ARTE BETONEIRA')
    expect(s.linhas[0].client_name).toBe('HMIX')
    expect(s.linhas[0].value).toBe(60)
  })

  it('soma o total dos jobs', () => {
    const s = montarSnapshotDaFatura(
      [job(), job({ id: 'j2', name: 'SITE', type: 'fechado', fixed_value: 200 })],
      new Date('2026-12-28T10:00:00')
    )
    expect(s.total).toBe(260)
  })

  it('guarda os itens do pacote', () => {
    const s = montarSnapshotDaFatura(
      [job({ type: 'pacote', fixed_value: 150, pack_delivered: 10, pack_total: 10,
             pack_items: [{ title: 'POST 01', url: 'https://x/1' }] })],
      new Date('2026-12-28T10:00:00')
    )
    expect(s.linhas[0].pack_items).toEqual([{ title: 'POST 01', url: 'https://x/1' }])
  })

  it('põe cada alteração logo abaixo do job original', () => {
    const s = montarSnapshotDaFatura(
      [job({ id: 'alt', name: 'ARTE — ALT 2', parent_job_id: 'j1' }), job({ id: 'j1' })],
      new Date('2026-12-28T10:00:00')
    )
    expect(s.linhas.map(l => l.job_id)).toEqual(['j1', 'alt'])
  })

  it('guarda como o valor foi calculado, para a fatura poder explicá-lo', () => {
    const s = montarSnapshotDaFatura([job()], new Date('2026-12-28T10:00:00'))
    expect(s.linhas[0].hours).toBe(3)
    expect(s.linhas[0].hourly_rate).toBe(20)
  })

  it('guarda o andamento do pacote fechado', () => {
    // Só pacote fechado entra na fatura; o em andamento vale zero e fica de
    // fora (ver "não leva pacote que ainda não fechou").
    const s = montarSnapshotDaFatura(
      [job({ type: 'pacote', fixed_value: 150, pack_delivered: 10, pack_total: 10 })],
      new Date('2026-12-28T10:00:00')
    )
    expect(s.linhas[0].pack_delivered).toBe(10)
    expect(s.linhas[0].pack_total).toBe(10)
    expect(s.linhas[0].fixed_value).toBe(150)
  })

  it('não leva para a fatura job sem valor', () => {
    // Um job a R$ 0,00 não é cobrança: ou o valor ainda não foi definido, ou
    // o pacote não fechou. Mandar isso para o cliente é constrangedor.
    const s = montarSnapshotDaFatura(
      [job(), job({ id: 'zerado', name: 'SEM VALOR', type: 'fechado', fixed_value: 0, hours: undefined })],
      new Date('2026-12-28T10:00:00')
    )
    expect(s.linhas.map(l => l.job_id)).toEqual(['j1'])
    expect(s.total).toBe(60)
  })

  it('não leva pacote que ainda não fechou', () => {
    const s = montarSnapshotDaFatura(
      [job({ type: 'pacote', fixed_value: 150, pack_delivered: 4, pack_total: 10 })],
      new Date('2026-12-28T10:00:00')
    )
    expect(s.linhas).toEqual([])
  })

  it('guarda vazio quando não há job nenhum', () => {
    const s = montarSnapshotDaFatura([], new Date('2026-12-28T10:00:00'))
    expect(s.linhas).toEqual([])
    expect(s.total).toBe(0)
  })
})

describe('snapshotsIguais', () => {
  it('diz que são iguais mesmo gerados em horas diferentes', () => {
    const a = montarSnapshotDaFatura([job()], new Date('2026-12-28T10:00:00'))
    const b = montarSnapshotDaFatura([job()], new Date('2026-12-29T18:30:00'))
    expect(snapshotsIguais(a, b)).toBe(true)
  })

  it('diz que são diferentes quando entrou um job novo', () => {
    const a = montarSnapshotDaFatura([job()], new Date('2026-12-28T10:00:00'))
    const b = montarSnapshotDaFatura([job(), job({ id: 'j2' })], new Date('2026-12-28T10:00:00'))
    expect(snapshotsIguais(a, b)).toBe(false)
  })

  it('diz que são diferentes quando o valor mudou', () => {
    const a = montarSnapshotDaFatura([job()], new Date('2026-12-28T10:00:00'))
    const b = montarSnapshotDaFatura([job({ hours: 10 })], new Date('2026-12-28T10:00:00'))
    expect(snapshotsIguais(a, b)).toBe(false)
  })

  it('trata fatura antiga sem snapshot como diferente', () => {
    const b = montarSnapshotDaFatura([job()], new Date('2026-12-28T10:00:00'))
    expect(snapshotsIguais(null, b)).toBe(false)
  })
})
