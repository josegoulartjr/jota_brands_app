import { describe, it, expect } from 'vitest'
import { podePassarSemLogin } from '../rotas-publicas'

describe('podePassarSemLogin', () => {
  it('deixa passar o retrato diario, que roda sem ninguem logado', () => {
    expect(podePassarSemLogin('/api/backup')).toBe(true)
  })

  it('deixa passar a chamada que impede o banco de pausar', () => {
    expect(podePassarSemLogin('/api/keep-alive')).toBe(true)
  })

  it('deixa passar a fatura, que o cliente abre sem conta', () => {
    expect(podePassarSemLogin('/fatura/abc-123')).toBe(true)
  })

  it('deixa passar a tela de login e os arquivos do aplicativo', () => {
    expect(podePassarSemLogin('/login')).toBe(true)
    expect(podePassarSemLogin('/manifest.json')).toBe(true)
    expect(podePassarSemLogin('/sw.js')).toBe(true)
    expect(podePassarSemLogin('/offline.html')).toBe(true)
  })

  it('barra as telas do dono', () => {
    expect(podePassarSemLogin('/')).toBe(false)
    expect(podePassarSemLogin('/kanban')).toBe(false)
    expect(podePassarSemLogin('/financeiro')).toBe(false)
    expect(podePassarSemLogin('/lixeira')).toBe(false)
    expect(podePassarSemLogin('/faturas')).toBe(false)
    expect(podePassarSemLogin('/configuracoes')).toBe(false)
  })

  it('barra as rotas que mandam dado para fora', () => {
    expect(podePassarSemLogin('/api/push/send')).toBe(false)
    expect(podePassarSemLogin('/api/clickup')).toBe(false)
  })

  it('não se deixa enganar por um endereço parecido', () => {
    expect(podePassarSemLogin('/api/backup-falso')).toBe(false)
    expect(podePassarSemLogin('/faturas-secreto')).toBe(false)
  })
})
