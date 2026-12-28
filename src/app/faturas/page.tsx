'use client'
import { useState, useEffect, useCallback, useMemo } from 'react'
import { FileText, ExternalLink, Copy, Archive } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Select } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, formatDate, getMonthName, MONTHS } from '@/lib/utils'
import { descreverFalha } from '@/lib/erros'
import type { Client } from '@/types/database'
import type { SnapshotDaFatura } from '@/lib/fatura-snapshot'
import toast from 'react-hot-toast'

interface FaturaDoHistorico {
  id: string
  token: string
  month: number
  year: number
  created_at: string
  total: number | null
  snapshot: SnapshotDaFatura | null
  client_id: string | null
  client_ids: string[] | null
  substituida_por: string | null
}

export default function FaturasPage() {
  const [faturas, setFaturas] = useState<FaturaDoHistorico[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)

  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroMes, setFiltroMes] = useState('')
  const [filtroAno, setFiltroAno] = useState('')
  const [geradaDe, setGeradaDe] = useState('')
  const [geradaAte, setGeradaAte] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const [fat, cli] = await Promise.all([
      supabase.from('invoices').select('*').order('created_at', { ascending: false }),
      supabase.from('clients').select('*').order('name'),
    ])
    if (fat.error) toast.error(descreverFalha('Não foi possível abrir o histórico', fat.error))
    else setFaturas((fat.data || []) as FaturaDoHistorico[])
    if (cli.data) setClients(cli.data as Client[])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const nomeDoCliente = useCallback(
    (id: string) => clients.find(c => c.id === id)?.name || 'Cliente',
    [clients]
  )

  function clientesDaFatura(f: FaturaDoHistorico): string[] {
    if (f.client_ids?.length) return f.client_ids
    return f.client_id ? [f.client_id] : []
  }

  const filtradas = useMemo(() => faturas
    // Só faturas que guardaram o próprio conteúdo. As seis anteriores a
    // 28/12/2026 não têm retrato: mostrariam a lista montada ao vivo, que já
    // não corresponde ao que o cliente recebeu.
    .filter(f => !!f.snapshot)
    .filter(f => !filtroCliente || clientesDaFatura(f).includes(filtroCliente))
    .filter(f => !filtroMes || f.month === Number(filtroMes))
    .filter(f => !filtroAno || f.year === Number(filtroAno))
    .filter(f => !geradaDe || f.created_at.slice(0, 10) >= geradaDe)
    .filter(f => !geradaAte || f.created_at.slice(0, 10) <= geradaAte),
    [faturas, filtroCliente, filtroMes, filtroAno, geradaDe, geradaAte])

  const anos = useMemo(
    () => Array.from(new Set(faturas.map(f => f.year))).sort((a, b) => b - a),
    [faturas]
  )

  const somaFiltrada = filtradas.reduce((s, f) => s + (f.total || 0), 0)

  function copiarLink(token: string) {
    navigator.clipboard.writeText(`${window.location.origin}/fatura/${token}`)
    toast.success('Link copiado')
  }

  return (
    <div className="p-6 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-white">Histórico de Faturas</h1>
        <p className="text-zinc-400 text-sm mt-0.5">
          Toda fatura gerada fica aqui, com o conteúdo que o cliente recebeu.
        </p>
      </div>

      {/* Filtros */}
      <div className="rounded-xl p-4 mb-4" style={{ backgroundColor: '#1C1C1C', border: '1px solid #2A2A2A' }}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-zinc-500 mb-1 block">Cliente</label>
            <Select value={filtroCliente} onChange={e => setFiltroCliente(e.target.value)}>
              <option value="">Todos</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs text-zinc-500 mb-1 block">Competência</label>
            <div className="flex gap-2">
              <Select value={filtroMes} onChange={e => setFiltroMes(e.target.value)}>
                <option value="">Mês</option>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </Select>
              <Select value={filtroAno} onChange={e => setFiltroAno(e.target.value)}>
                <option value="">Ano</option>
                {anos.map(a => <option key={a} value={a}>{a}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <label className="text-xs text-zinc-500 mb-1 block">Gerada entre</label>
            <div className="flex gap-2">
              <Input type="date" value={geradaDe} onChange={e => setGeradaDe(e.target.value)} />
              <Input type="date" value={geradaAte} onChange={e => setGeradaAte(e.target.value)} />
            </div>
          </div>
        </div>
        {filtradas.length > 0 && (
          <p className="text-xs mt-3" style={{ color: '#888' }}>
            {filtradas.length} fatura(s) · {formatCurrency(somaFiltrada)}
          </p>
        )}
      </div>

      {loading ? (
        <p className="text-zinc-500 text-sm">Abrindo...</p>
      ) : filtradas.length === 0 ? (
        <div className="rounded-xl p-10 text-center" style={{ backgroundColor: '#1C1C1C', border: '1px solid #2A2A2A' }}>
          <FileText size={28} className="mx-auto mb-3" style={{ color: '#444' }} />
          <p className="text-zinc-400 text-sm">
            {faturas.length === 0 ? 'Nenhuma fatura ainda.' : 'Nenhuma fatura com estes filtros.'}
          </p>
          {faturas.length > 0 && filtradas.length === 0 && (
            <p className="text-zinc-600 text-xs mt-1">
              As faturas anteriores a 28/12/2026 não guardaram o próprio conteúdo e não entram aqui.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtradas.map(f => {
            const ids = clientesDaFatura(f)
            const quantos = f.snapshot?.linhas?.length ?? 0
            return (
              <div
                key={f.id}
                className="rounded-xl p-4 flex items-center gap-4"
                style={{ backgroundColor: '#1C1C1C', border: '1px solid #2A2A2A' }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-white text-sm font-medium">
                      {getMonthName(f.month)}/{f.year}
                    </p>
                    {ids.length === 0
                      ? <Badge style={{ backgroundColor: '#2A2A2A', color: '#888' }}>Todos os clientes</Badge>
                      : ids.map(id => (
                          <Badge key={id} style={{ backgroundColor: '#B7281826', color: '#E8897C' }}>
                            {nomeDoCliente(id)}
                          </Badge>
                        ))}
                    {f.substituida_por && (
                      <Badge style={{ backgroundColor: '#2A2A2A', color: '#888' }}>
                        <Archive size={11} /> substituída
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs mt-1" style={{ color: '#888' }}>
                    {formatCurrency(f.total || 0)} · {quantos} job(s) · gerada em {formatDate(f.created_at)}
                  </p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    onClick={() => copiarLink(f.token)}
                    title="Copiar link"
                    className="p-2 rounded-lg transition-colors hover:bg-white/5"
                    style={{ color: '#888' }}
                  >
                    <Copy size={15} />
                  </button>
                  <a
                    href={`/fatura/${f.token}`}
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir fatura"
                    className="p-2 rounded-lg transition-colors hover:bg-white/5 inline-flex"
                    style={{ color: '#888' }}
                  >
                    <ExternalLink size={15} />
                  </a>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
