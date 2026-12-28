import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

/**
 * Mantem o projeto do Supabase acordado.
 *
 * O plano gratuito pausa o banco apos cerca de 7 dias sem nenhuma requisicao.
 * Quando isso acontece o app inteiro para: o login falha, as telas ficam
 * vazias e nada indica o motivo. A Vercel chama esta rota uma vez por dia
 * (ver vercel.json) e a consulta abaixo conta como atividade.
 */

export const dynamic = 'force-dynamic'

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !chave) {
    console.error('[keep-alive] variaveis do Supabase ausentes neste ambiente')
    return NextResponse.json(
      { ok: false, motivo: 'configuracao-ausente' },
      { status: 500 }
    )
  }

  const supabase = createClient(url, chave)
  const { error } = await supabase
    .from('clients')
    .select('id', { head: true, count: 'exact' })

  if (error) {
    console.error('[keep-alive] o banco nao respondeu', {
      code: error.code,
      message: error.message,
    })
    return NextResponse.json(
      { ok: false, motivo: 'banco-nao-respondeu' },
      { status: 503 }
    )
  }

  return NextResponse.json({ ok: true, em: new Date().toISOString() })
}
