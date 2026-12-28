'use client'
import { useState, useEffect, useCallback } from 'react'
import { Trash2, RotateCcw, AlertTriangle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, calculateJobValue, getMonthName } from '@/lib/utils'
import { descreverFalha } from '@/lib/erros'
import { restaurarJob, apagarDeVez, diasNaLixeira } from '@/lib/lixeira'
import type { Job, Client } from '@/types/database'
import toast from 'react-hot-toast'

type JobNaLixeira = Job & { client?: Client | null }

export default function LixeiraPage() {
  const [jobs, setJobs] = useState<JobNaLixeira[]>([])
  const [loading, setLoading] = useState(true)
  const [agindo, setAgindo] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('jobs')
      .select('*, client:clients(*)')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
    if (error) toast.error(descreverFalha('Não foi possível abrir a lixeira', error))
    else setJobs((data || []) as JobNaLixeira[])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  async function handleRestaurar(job: JobNaLixeira) {
    setAgindo(job.id)
    if (await restaurarJob(job.id)) {
      toast.success(`"${job.name}" voltou para o Kanban`)
      load()
    }
    setAgindo(null)
  }

  async function handleApagar(job: JobNaLixeira) {
    const valor = formatCurrency(calculateJobValue(job))
    if (!confirm(
      `Apagar "${job.name}" (${valor}) DE VEZ?\n\n` +
      `Isso não tem volta: o job sai do banco e não aparece em lugar nenhum, ` +
      `nem aqui na lixeira. Para só tirar do Kanban, deixe na lixeira.`
    )) return
    setAgindo(job.id)
    if (await apagarDeVez(job.id)) {
      toast.success('Apagado de vez')
      load()
    }
    setAgindo(null)
  }

  const agora = new Date()

  return (
    <div className="p-6 max-w-5xl">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-white">Lixeira</h1>
        <p className="text-zinc-400 text-sm mt-0.5">
          O que foi excluído fica aqui. Nada sai daqui sozinho — só você apaga de vez.
        </p>
      </div>

      {loading ? (
        <p className="text-zinc-500 text-sm">Abrindo...</p>
      ) : jobs.length === 0 ? (
        <div className="rounded-xl p-10 text-center" style={{ backgroundColor: '#1C1C1C', border: '1px solid #2A2A2A' }}>
          <Trash2 size={28} className="mx-auto mb-3" style={{ color: '#444' }} />
          <p className="text-zinc-400 text-sm">A lixeira está vazia.</p>
          <p className="text-zinc-600 text-xs mt-1">Nada foi excluído.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map(job => {
            const dias = job.deleted_at ? diasNaLixeira(job.deleted_at, agora) : 0
            return (
              <div
                key={job.id}
                className="rounded-xl p-4 flex items-center gap-4"
                style={{ backgroundColor: '#1C1C1C', border: '1px solid #2A2A2A' }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-white text-sm font-medium truncate">{job.name}</p>
                    {job.client && (
                      <Badge style={{ backgroundColor: `${job.client.color}26`, color: job.client.color }}>
                        {job.client.name}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs mt-1" style={{ color: '#888' }}>
                    {formatCurrency(calculateJobValue(job))}
                    {' · '}{getMonthName(job.period_month)}/{job.period_year}
                    {' · '}excluído {dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    onClick={() => handleRestaurar(job)}
                    disabled={agindo === job.id}
                    className="text-xs"
                  >
                    <RotateCcw size={14} /> Restaurar
                  </Button>
                  <button
                    onClick={() => handleApagar(job)}
                    disabled={agindo === job.id}
                    className="px-3 py-2 rounded-lg text-xs font-medium transition-colors hover:bg-white/5 disabled:opacity-40"
                    style={{ color: '#888' }}
                  >
                    Apagar de vez
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="mt-6 rounded-xl p-4 flex gap-3" style={{ backgroundColor: '#1C1C1C', border: '1px solid #2A2A2A' }}>
        <AlertTriangle size={16} className="shrink-0 mt-0.5" style={{ color: '#E8897C' }} />
        <p className="text-xs leading-relaxed" style={{ color: '#888' }}>
          Restaurar devolve o job para o Kanban no mesmo status e com o mesmo valor, e
          traz de volta o lançamento dele no Financeiro. Apagar de vez não tem volta.
        </p>
      </div>
    </div>
  )
}
