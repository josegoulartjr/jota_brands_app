import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { montarRetrato } from '@/lib/backup'

/**
 * Retrato diário do banco.
 *
 * Em 28/12/2026 ficou provado que a base de jobs de outubro desapareceu sem
 * deixar rastro: o plano gratuito do Supabase não tem backup nenhum, e a
 * ferramenta não guardava cópia. Esta rota grava, todo dia, uma cópia de tudo
 * na tabela `snapshots`.
 *
 * ATENÇÃO — por que precisa da chave de serviço:
 * todas as permissões do banco exigem usuário logado (RLS "TO authenticated").
 * Uma rota de cron não está logada. Com a chave pública ela leria ZERO e
 * gravaria um retrato vazio, parecendo sucesso. Por isso aqui:
 *   1. só roda com SUPABASE_SERVICE_ROLE_KEY definida;
 *   2. se recusa a gravar um retrato sem job nenhum.
 * Falhar alto é melhor do que gravar mentira.
 */

export const dynamic = 'force-dynamic'

const TABELAS = ['clients', 'jobs', 'pack_items', 'transactions', 'invoices', 'job_comments'] as const

export async function GET(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chaveDeServico = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !chaveDeServico) {
    console.error('[backup] SUPABASE_SERVICE_ROLE_KEY ausente: o retrato nao foi gravado')
    return NextResponse.json(
      {
        ok: false,
        motivo: 'chave-de-servico-ausente',
        explicacao:
          'Defina SUPABASE_SERVICE_ROLE_KEY no Vercel. Sem ela o retrato sairia vazio, ' +
          'porque as permissoes do banco exigem usuario logado.',
      },
      { status: 500 }
    )
  }

  // A Vercel manda este cabeçalho nos crons; sem ele, exige o segredo do cron.
  const segredo = process.env.CRON_SECRET
  const autorizacao = request.headers.get('authorization')
  if (segredo && autorizacao !== `Bearer ${segredo}`) {
    return NextResponse.json({ ok: false, motivo: 'nao-autorizado' }, { status: 401 })
  }

  const supabase = createClient(url, chaveDeServico, { auth: { persistSession: false } })

  const tabelas: Record<string, unknown[]> = {}
  for (const nome of TABELAS) {
    const { data, error } = await supabase.from(nome).select('*')
    if (error) {
      console.error(`[backup] falhou ao ler ${nome}:`, error.message)
      return NextResponse.json(
        { ok: false, motivo: 'leitura-falhou', tabela: nome, erro: error.message },
        { status: 500 }
      )
    }
    tabelas[nome] = data || []
  }

  const retrato = montarRetrato(tabelas as never, new Date())

  // Nunca gravar um retrato vazio por cima do histórico: um banco sem job
  // nenhum é sinal de leitura barrada, não de empresa sem trabalho.
  if (retrato.total_jobs === 0 && retrato.total_clientes === 0) {
    console.error('[backup] retrato vazio: nada foi gravado')
    return NextResponse.json(
      { ok: false, motivo: 'retrato-vazio', explicacao: 'Leu zero jobs e zero clientes. Nao gravei.' },
      { status: 500 }
    )
  }

  const { error } = await supabase.from('snapshots').insert({
    tipo: 'diario',
    total_jobs: retrato.total_jobs,
    total_clientes: retrato.total_clientes,
    total_lancamentos: retrato.total_lancamentos,
    conteudo: retrato.conteudo,
  })

  if (error) {
    console.error('[backup] falhou ao gravar o retrato:', error.message)
    return NextResponse.json({ ok: false, motivo: 'gravacao-falhou', erro: error.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    jobs: retrato.total_jobs,
    clientes: retrato.total_clientes,
    lancamentos: retrato.total_lancamentos,
  })
}
