'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AuthError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

/**
 * Traduz a falha do Supabase para uma frase que diz o que de fato aconteceu.
 * Antes, toda falha virava "Email ou senha incorretos" e escondia a causa real
 * (chave ausente no ambiente, email nao confirmado, bloqueio por tentativas).
 */
function mensagemDeFalha(error: AuthError): string {
  const codigo = error.code ?? ''
  const texto = error.message.toLowerCase()

  if (codigo === 'invalid_credentials' || texto.includes('invalid login credentials')) {
    return 'Email ou senha incorretos.'
  }

  if (codigo === 'email_not_confirmed' || texto.includes('email not confirmed')) {
    return 'Este email ainda não foi confirmado. Confirme o usuário no painel do Supabase.'
  }

  if (codigo === 'user_not_found' || texto.includes('user not found')) {
    return 'Não existe usuário cadastrado com este email.'
  }

  if (error.status === 429 || codigo === 'over_request_rate_limit') {
    return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'
  }

  if (texto.includes('api key') || texto.includes('apikey')) {
    return 'A chave do Supabase está inválida ou faltando neste ambiente.'
  }

  if (error.name === 'AuthRetryableFetchError' || texto.includes('failed to fetch')) {
    return 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.'
  }

  return `Não foi possível entrar: ${error.message}`
}

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      console.error('Falha no login', {
        code: error.code,
        status: error.status,
        message: error.message,
      })
      setError(mensagemDeFalha(error))
      setLoading(false)
      return
    }

    router.push('/')
    router.refresh()
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#111111' }}>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-white">Jota Brands</h1>
          <p className="text-sm mt-1" style={{ color: '#888' }}>Financeiro</p>
        </div>

        <form onSubmit={handleLogin} className="rounded-xl p-8 flex flex-col gap-4" style={{ backgroundColor: '#1C1C1C', border: '1px solid #2E2E2E' }}>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium" style={{ color: '#aaa' }}>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="rounded-lg px-3 py-2 text-sm text-white outline-none focus:ring-2"
              style={{ backgroundColor: '#2a2a2a', border: '1px solid #3a3a3a' }}
              placeholder="seu@email.com"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium" style={{ color: '#aaa' }}>Senha</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="rounded-lg px-3 py-2 text-sm text-white outline-none"
              style={{ backgroundColor: '#2a2a2a', border: '1px solid #3a3a3a' }}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-sm text-red-400">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 rounded-lg py-2 text-sm font-semibold text-white transition-opacity disabled:opacity-50"
            style={{ backgroundColor: '#B72818' }}
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  )
}
