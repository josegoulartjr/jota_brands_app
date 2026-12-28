/**
 * Horas em linguagem de gente.
 *
 * O banco guarda hora como número decimal (meia hora = 0,5), porque é assim
 * que o valor é calculado: horas × valor da hora. Mas ninguém anota trabalho
 * em decimal — anota "uma hora e meia". A tela passa a falar 1h30; a conversão
 * acontece aqui, nos dois sentidos.
 */

const MINUTOS_POR_HORA = 60

/**
 * Lê o que a pessoa digitou e devolve horas decimais.
 * Aceita 1:30, 1h30, 1h 30min, 30min, 2, 2h, 1,5 e 1.5.
 * Devolve null quando não dá para entender — quem chama decide o que dizer.
 */
export function interpretarHoras(texto: string): number | null {
  const limpo = (texto || '').trim().toLowerCase()
  if (!limpo) return null

  // 1:30 | 1h30 | 1h 30min | 1 h 30
  const comMinutos = limpo.match(/^(\d+)\s*(?::|h)\s*(\d{1,2})\s*(?:min|m)?$/)
  if (comMinutos) {
    const horas = Number(comMinutos[1])
    const minutos = Number(comMinutos[2])
    if (minutos > 59) return null
    return horas + minutos / MINUTOS_POR_HORA
  }

  // 30min | 90min | 45 m
  const soMinutos = limpo.match(/^(\d+)\s*(?:min|m)$/)
  if (soMinutos) return Number(soMinutos[1]) / MINUTOS_POR_HORA

  // 2h
  const soHoras = limpo.match(/^(\d+)\s*h$/)
  if (soHoras) return Number(soHoras[1])

  // 1,5 | 1.5 | 2 — o decimal de sempre.
  const decimal = limpo.match(/^(\d+)(?:[.,](\d+))?$/)
  if (decimal) return Number(`${decimal[1]}.${decimal[2] ?? '0'}`)

  return null
}

/** Mostra horas decimais como 2h, 1h30 ou 30min. */
export function formatarHoras(horas: number | null | undefined): string {
  if (!horas || horas <= 0) return '0h'

  // Arredonda antes de separar: 1,9999 h tem que virar 2h, nunca "1h60".
  const totalMinutos = Math.round(horas * MINUTOS_POR_HORA)
  const h = Math.floor(totalMinutos / MINUTOS_POR_HORA)
  const min = totalMinutos % MINUTOS_POR_HORA

  if (h === 0) return `${min}min`
  if (min === 0) return `${h}h`
  return `${h}h${String(min).padStart(2, '0')}`
}
