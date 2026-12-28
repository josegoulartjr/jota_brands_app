import { describe, it, expect } from 'vitest'
import { interpretarHoras, formatarHoras } from '../horas'

describe('interpretarHoras', () => {
  it('entende hora e minuto com dois pontos', () => {
    expect(interpretarHoras('1:30')).toBe(1.5)
    expect(interpretarHoras('0:30')).toBe(0.5)
    expect(interpretarHoras('2:15')).toBe(2.25)
  })

  it('entende o jeito que se escreve à mão', () => {
    expect(interpretarHoras('1h30')).toBe(1.5)
    expect(interpretarHoras('1h 30min')).toBe(1.5)
    expect(interpretarHoras('1 h 30')).toBe(1.5)
  })

  it('entende só minutos', () => {
    expect(interpretarHoras('30min')).toBe(0.5)
    expect(interpretarHoras('90min')).toBe(1.5)
  })

  it('entende hora cheia', () => {
    expect(interpretarHoras('2')).toBe(2)
    expect(interpretarHoras('2h')).toBe(2)
  })

  it('continua aceitando o decimal de antes, com vírgula ou ponto', () => {
    expect(interpretarHoras('1,5')).toBe(1.5)
    expect(interpretarHoras('1.5')).toBe(1.5)
    expect(interpretarHoras('0,25')).toBe(0.25)
  })

  it('ignora espaço sobrando', () => {
    expect(interpretarHoras('  1:30  ')).toBe(1.5)
  })

  it('devolve nulo quando não dá para entender', () => {
    expect(interpretarHoras('')).toBe(null)
    expect(interpretarHoras('abc')).toBe(null)
    expect(interpretarHoras('-2')).toBe(null)
  })

  it('não aceita minuto acima de 59', () => {
    expect(interpretarHoras('1:75')).toBe(null)
  })
})

describe('formatarHoras', () => {
  it('mostra hora cheia sem minuto', () => {
    expect(formatarHoras(2)).toBe('2h')
  })

  it('mostra hora e minuto juntos', () => {
    expect(formatarHoras(1.5)).toBe('1h30')
    expect(formatarHoras(2.25)).toBe('2h15')
  })

  it('mostra só os minutos quando não chega a uma hora', () => {
    expect(formatarHoras(0.5)).toBe('30min')
    expect(formatarHoras(0.25)).toBe('15min')
  })

  it('mostra zero de forma legível', () => {
    expect(formatarHoras(0)).toBe('0h')
    expect(formatarHoras(null)).toBe('0h')
    expect(formatarHoras(undefined)).toBe('0h')
  })

  it('arredonda para o minuto, sem sobrar segundo', () => {
    expect(formatarHoras(1 / 3)).toBe('20min')
  })

  it('não deixa aparecer 60 minutos', () => {
    // 1,999 h arredonda para 120 min: tem que virar 2h, nunca "1h60".
    expect(formatarHoras(1.9999)).toBe('2h')
  })

  it('o que foi escrito volta igual', () => {
    expect(formatarHoras(interpretarHoras('1:30')!)).toBe('1h30')
    expect(formatarHoras(interpretarHoras('90min')!)).toBe('1h30')
  })
})
