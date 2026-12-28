'use client'
import { useEffect, useState, use, Fragment } from 'react'
import { supabase } from '@/lib/supabase'
import { formatCurrency, getMonthName, calculateJobValue, getPackTag } from '@/lib/utils'
import type { Job, Client, PackItem } from '@/types/database'
import { ordenarComAlteracoes } from '@/lib/alteracoes'
import type { LinhaDaFatura } from '@/lib/fatura-snapshot'
import { formatarHoras } from '@/lib/horas'

interface JobWithClient extends Job { client?: Client; pack_items?: PackItem[] }

function safeUrl(url?: string | null): string | undefined {
  if (!url) return undefined
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

const INVOICE_STYLES = `
  .fatura-row { transition: background-color 0.15s ease; }
  .fatura-row:hover { background-color: #222; }
  .fatura-job-link { color: #fff; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
  .fatura-job-link:hover { color: #E5321E; text-decoration: underline; text-underline-offset: 3px; }
  .fatura-job-link .fatura-ext { opacity: 0.4; font-size: 11px; transition: opacity 0.15s ease; }
  .fatura-job-link:hover .fatura-ext { opacity: 1; }
  .fatura-pack-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; margin: 0 -8px; border-radius: 6px; color: #ccc; font-size: 12px; text-decoration: none; word-break: break-word; transition: background-color 0.15s ease, color 0.15s ease; }
  a.fatura-pack-item:hover { background-color: #222; color: #E5321E; }
  .fatura-pack-item .fatura-ext { opacity: 0.4; font-size: 11px; transition: opacity 0.15s ease; }
  a.fatura-pack-item:hover .fatura-ext { opacity: 1; }
`

export default function FaturaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const [jobs, setJobs] = useState<JobWithClient[]>([])
  const [invoice, setInvoice] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [collapsedPacks, setCollapsedPacks] = useState<Set<string>>(new Set())

  function togglePack(id: string) {
    setCollapsedPacks(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  useEffect(() => {
    async function load() {
      const { data: inv } = await supabase
        .from('invoices').select('*').eq('token', token).maybeSingle()

      if (!inv) { setNotFound(true); setLoading(false); return }
      setInvoice(inv)

      // A partir de 28/12/2026 a fatura guarda o próprio conteúdo ao ser
      // gerada. Quando o retrato existe, a página mostra EXATAMENTE o que o
      // cliente recebeu, mesmo que os jobs tenham mudado ou sumido depois.
      // Faturas antigas não têm retrato e seguem sendo montadas ao vivo, para
      // que os links já enviados não parem de abrir.
      const retrato = inv.snapshot as { linhas?: LinhaDaFatura[] } | null
      if (retrato?.linhas) {
        setJobs(retrato.linhas.map((l, i) => ({
          id: l.job_id,
          name: l.name,
          type: l.type,
          hours: l.hours,
          hourly_rate: l.hourly_rate,
          fixed_value: l.fixed_value,
          pack_delivered: l.pack_delivered,
          pack_total: l.pack_total,
          clickup_url: l.clickup_url,
          client: l.client_name ? { name: l.client_name, color: l.client_color } : undefined,
          pack_items: (l.pack_items || []).map((item, j) => ({
            ...item,
            // A ordem do retrato é a ordem que o cliente viu.
            created_at: String(j).padStart(4, '0'),
          })),
        })) as unknown as JobWithClient[])
        setLoading(false)
        return
      }

      const jobQuery = supabase
        .from('jobs').select('*, client:clients(*), pack_items(*)').is('deleted_at', null)
        .eq('period_month', inv.month).eq('period_year', inv.year).order('created_at')

      // Esta página é pública: ela busca apenas o que de fato exibe.
      // A consulta a `settings` foi removida — era um select('*') numa
      // tabela que guarda clickup_token e pix_key, e o resultado nunca
      // chegava a ser renderizado. Só apareceria na aba Rede do navegador
      // de quem abrisse o link da fatura.
      // Seleção múltipla grava client_ids; faturas antigas têm só
      // client_id; nenhum dos dois quer dizer "todos os clientes".
      const clientesDaFatura: string[] = inv.client_ids?.length
        ? inv.client_ids
        : inv.client_id ? [inv.client_id] : []

      const jobsRes = await (clientesDaFatura.length
        ? jobQuery.in('client_id', clientesDaFatura)
        : jobQuery)

      // A alteracao e um job como outro qualquer; so precisa aparecer logo
      // abaixo do original a que se refere, e nao solta no fim da fatura.
      // Mesma regra do retrato: job a R$ 0,00 nao e cobranca e nao aparece
      // para o cliente.
      setJobs(ordenarComAlteracoes(
        ((jobsRes.data || []) as JobWithClient[]).filter(j => calculateJobValue(j) > 0)
      ))
      setLoading(false)
    }
    load()
  }, [token])

  if (loading) return (
    <div style={{ background: '#111', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#888', fontFamily: 'sans-serif' }}>Carregando...</div>
    </div>
  )

  if (notFound) return (
    <div style={{ background: '#111', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif' }}>
      <div style={{ textAlign: 'center' }}>
        <p style={{ fontSize: 48, color: '#fff', marginBottom: 16 }}>404</p>
        <p style={{ color: '#888' }}>Fatura não encontrada ou link inválido.</p>
      </div>
    </div>
  )

  const total = jobs.reduce((sum, j) => sum + calculateJobValue(j), 0)
  // Nomes vêm dos jobs carregados, na ordem em que a fatura os seleciona,
  // sem repetir. Fatura sem cliente definido cobre a carteira inteira.
  const nomesDaFatura = Array.from(
    new Set(jobs.map(j => j.client?.name).filter((n): n is string => !!n))
  )
  const temClienteDefinido = invoice.client_ids?.length || invoice.client_id
  const clientName = temClienteDefinido
    ? (nomesDaFatura.join(' + ') || 'Cliente')
    : 'Todos os Clientes'
  const monthName = getMonthName(invoice.month)

  return (
    <div style={{ background: '#111111', minHeight: '100vh', padding: '40px 16px 64px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>
      <style>{INVOICE_STYLES}</style>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div style={{ background: '#B72818', borderRadius: '12px 12px 0 0', padding: '24px 28px' }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#fff', marginBottom: 4 }}>A sua fatura chegou!</div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>
            {monthName}/{invoice.year} · Agradecemos a parceria.
          </div>
        </div>

        <div style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderTop: 'none', borderRadius: '0 0 12px 12px', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #2a2a2a' }}>
                {['Job', 'Cliente', 'Tipo', 'Valor'].map(h => (
                  <th key={h} style={{ textAlign: h === 'Valor' ? 'right' : 'left', padding: '12px 20px', color: '#888', fontWeight: 500, fontSize: 12 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jobs.length === 0 && (
                <tr><td colSpan={4} style={{ textAlign: 'center', color: '#555', padding: '40px 20px' }}>Nenhum job encontrado.</td></tr>
              )}
              {jobs.map((job, i) => {
                const packItems = job.type === 'pacote'
                  ? [...(job.pack_items || [])].sort((a, b) => a.created_at.localeCompare(b.created_at))
                  : []
                const isOpen = !collapsedPacks.has(job.id)
                const clickupUrl = safeUrl(job.clickup_url)
                return (
                <Fragment key={job.id}>
                  <tr className="fatura-row" style={{ borderBottom: isOpen && packItems.length ? 'none' : (i < jobs.length - 1 ? '1px solid #222' : 'none') }}>
                    <td style={{ padding: '14px 20px', color: '#fff' }}>
                      {clickupUrl ? (
                        <a href={clickupUrl} target="_blank" rel="noopener noreferrer" className="fatura-job-link" title="Abrir tarefa no ClickUp">
                          {job.name}
                          <span className="fatura-ext" aria-hidden="true">↗</span>
                        </a>
                      ) : job.name}
                      {packItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => togglePack(job.id)}
                          aria-expanded={isOpen}
                          style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6, padding: 0, background: 'none', border: 'none', color: '#E5321E', fontSize: 12, cursor: 'pointer' }}
                        >
                          {isOpen ? 'Ocultar conteúdos' : `Ver conteúdos (${packItems.length})`}
                          <span style={{ display: 'inline-block', transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'none' }}>▾</span>
                        </button>
                      )}
                    </td>
                    <td style={{ padding: '14px 20px' }}>
                      {job.client && (
                        <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, color: '#fff', background: job.client.color || '#444' }}>
                          {job.client.name}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 20px', color: '#888', fontSize: 13 }}>
                      {job.type === 'hora' && `${formatarHoras(job.hours)} × R$${job.hourly_rate}/h`}
                      {job.type === 'fechado' && 'Valor fechado'}
                      {job.type === 'pacote' && getPackTag(job)}
                    </td>
                    <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600, color: '#fff' }}>
                      {formatCurrency(calculateJobValue(job))}
                    </td>
                  </tr>
                  {isOpen && packItems.length > 0 && (
                    <tr style={{ borderBottom: i < jobs.length - 1 ? '1px solid #222' : 'none' }}>
                      <td colSpan={4} style={{ padding: '0 20px 16px 20px' }}>
                        <div style={{ background: '#141414', border: '1px solid #222', borderRadius: 8, padding: '10px 14px' }}>
                          <p style={{ color: '#666', fontSize: 11, marginBottom: 6 }}>Conteúdos entregues ({packItems.length}):</p>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {packItems.map((item, n) => {
                              const itemUrl = safeUrl(item.url)
                              const label = `${n + 1}. ${item.title || item.url}`
                              return itemUrl ? (
                                <a key={item.id} href={itemUrl} target="_blank" rel="noopener noreferrer" className="fatura-pack-item" title="Abrir conteúdo no ClickUp">
                                  <span>{label}</span>
                                  <span className="fatura-ext" aria-hidden="true">↗</span>
                                </a>
                              ) : (
                                <span key={item.id} className="fatura-pack-item">{label}</span>
                              )
                            })}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
                )
              })}
            </tbody>
            {jobs.length > 0 && (
              <tfoot>
                <tr style={{ borderTop: '1px solid rgba(183,40,24,0.25)', background: 'rgba(183,40,24,0.06)' }}>
                  <td colSpan={3} style={{ padding: '16px 20px', color: '#E5321E', fontWeight: 700, fontSize: 15 }}>Total do período</td>
                  <td style={{ padding: '16px 20px', textAlign: 'right', color: '#E5321E', fontWeight: 700, fontSize: 15 }}>{formatCurrency(total)}</td>
                </tr>
              </tfoot>
            )}
          </table>

          <div style={{ borderTop: '1px solid #2a2a2a', padding: '24px 28px', display: 'flex', justifyContent: 'center' }}>
              <img src="/qr-code.png" alt="QR Code Pix" width={340} height={340}
                style={{ borderRadius: 8, background: '#fff', padding: 8 }} />
            </div>
        </div>

      </div>
    </div>
  )
}
