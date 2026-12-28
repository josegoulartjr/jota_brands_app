import { describe, it, expect } from 'vitest'
import { textoDaExclusaoDeCliente, textoDaExclusaoDeJob, diasNaLixeira } from '../lixeira-textos'

describe('textoDaExclusaoDeCliente', () => {
  it('diz quantos jobs vão junto, nomeando o cliente', () => {
    expect(textoDaExclusaoDeCliente('CLARIÔ', 7)).toContain('7 jobs')
    expect(textoDaExclusaoDeCliente('CLARIÔ', 7)).toContain('CLARIÔ')
  })

  it('usa o singular quando é um job só', () => {
    const t = textoDaExclusaoDeCliente('HMIX', 1)
    expect(t).toContain('1 job ')
    expect(t).not.toContain('1 jobs')
  })

  it('não fala em jobs quando o cliente não tem nenhum', () => {
    expect(textoDaExclusaoDeCliente('HVO', 0)).not.toMatch(/job/i)
  })

  it('sempre avisa que dá para restaurar', () => {
    expect(textoDaExclusaoDeCliente('HVO', 3)).toMatch(/lixeira/i)
  })
})

describe('textoDaExclusaoDeJob', () => {
  it('nomeia o job e diz que vai para a lixeira', () => {
    const t = textoDaExclusaoDeJob('SITE HVO')
    expect(t).toContain('SITE HVO')
    expect(t).toMatch(/lixeira/i)
  })
})

describe('diasNaLixeira', () => {
  it('conta os dias desde que foi excluído', () => {
    expect(diasNaLixeira('2026-12-25T10:00:00Z', new Date('2026-12-28T10:00:00Z'))).toBe(3)
  })

  it('conta zero no mesmo dia', () => {
    expect(diasNaLixeira('2026-12-28T08:00:00Z', new Date('2026-12-28T10:00:00Z'))).toBe(0)
  })
})
