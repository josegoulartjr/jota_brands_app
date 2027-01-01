'use client'
import { useState, useEffect, useCallback } from 'react'
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd'
import type { DropResult } from '@hello-pangea/dnd'
import { RefreshCw, ExternalLink, Settings2, Clock, DollarSign, Check, X, Trash2, Link, Package, MessageSquare, GitBranch } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { formatCurrency, getMonthName, calculateJobValue, computePackProgress, getPackTag, MONTHS } from '@/lib/utils'
import { descreverFalha } from '@/lib/erros'
import { aplicarNoFinanceiro, acertarValorNoFinanceiro } from '@/lib/financeiro-jobs-sync'
import { proximoNomeDeAlteracao } from '@/lib/alteracoes'
import { interpretarHoras, formatarHoras } from '@/lib/horas'
import {
  MODOS_DE_ORDEM, ordenarColuna, moverNaLista, posicoesAlteradas, lerModos,
  temPosicao, chegadaNaColuna,
  type ModoDeOrdem, type ModosPorColuna,
} from '@/lib/kanban-ordem'
import { enviarJobParaLixeira, textoDaExclusaoDeJob } from '@/lib/lixeira'
import type { Job, Client, Settings, JobComment, PackItem } from '@/types/database'
import toast from 'react-hot-toast'
import { notifyPush } from '@/lib/push'
import { fetchClickUpTitle, fillMissingPackTitles } from '@/lib/clickup'

const CURRENT_YEAR = new Date().getFullYear()
const YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1]

interface JobWithClient extends Job { client?: Client; job_comments?: { count: number }[] }

const COLUMNS = {
  backlog:   { label: 'Backlog',   statuses: ['concluido'], targetStatus: 'concluido', accent: '#3A3A3A' },
  faturados: { label: 'Faturados', statuses: ['faturado'],  targetStatus: 'faturado',  accent: '#B72818' },
  pagos:     { label: 'Pagos',     statuses: ['pago'],      targetStatus: 'pago',      accent: '#059669' },
} as const
type ColKey = keyof typeof COLUMNS

const CHAVE_DOS_MODOS = 'kanban-ordem-das-colunas'

const STATUS_BADGE: Record<string, { label: string; color: string }> = {
  concluido: { label: 'Backlog',   color: '#888888' },
  faturado:  { label: 'Faturado',  color: '#B72818' },
  pago:      { label: 'Pago',      color: '#059669' },
}

interface JobForm {
  name: string; client_id: string; period_month: number; period_year: number
  type: 'hora' | 'fechado' | 'pacote'; hours: string; hourly_rate: string; fixed_value: string
  pack_total: string
  clickup_url: string; status: string; notes: string
  parent_job_id: string
}

function emptyForm(status = 'concluido'): JobForm {
  return {
    name: '', client_id: '', period_month: new Date().getMonth() + 1, period_year: CURRENT_YEAR,
    type: 'fechado', hours: '', hourly_rate: '40', fixed_value: '',
    pack_total: '10',
    clickup_url: '', status, notes: '',
    parent_job_id: '',
  }
}

// -------- Card --------
function JobCard({
  job, index, onEdit, onDelete, selected, onSelect, original, alteracoes, onAlteracao,
}: {
  job: JobWithClient; index: number
  onEdit: (j: JobWithClient) => void
  onDelete: (id: string) => void
  selected: boolean
  onSelect: (id: string, value: boolean) => void
  original?: JobWithClient
  alteracoes: JobWithClient[]
  onAlteracao: (j: JobWithClient) => void
}) {
  const value = calculateJobValue(job)
  const valorDasAlteracoes = alteracoes.reduce((soma, a) => soma + calculateJobValue(a), 0)
  const sb = STATUS_BADGE[job.status]
  const commentCount = job.job_comments?.[0]?.count ?? 0
  return (
    <Draggable draggableId={job.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          onClick={() => onEdit(job)}
          className="rounded-xl p-4 cursor-pointer select-none transition-shadow"
          style={{
            backgroundColor: snapshot.isDragging ? '#2A2A2A' : selected ? '#221010' : '#1E1E1E',
            border: selected ? '1px solid #B72818' : '1px solid #2E2E2E',
            boxShadow: snapshot.isDragging ? '0 8px 24px rgba(0,0,0,0.5)' : undefined,
            marginBottom: 8,
            ...provided.draggableProps.style,
          }}
        >
          {/* Título com checkbox */}
          <div className="flex items-start gap-2 mb-2">
            <div
              onClick={e => { e.stopPropagation(); onSelect(job.id, !selected) }}
              className="shrink-0 w-4 h-4 mt-0.5 rounded flex items-center justify-center cursor-pointer transition-all"
              style={{
                backgroundColor: selected ? '#B72818' : 'transparent',
                border: selected ? '1.5px solid #B72818' : '1.5px solid #555',
              }}
            >
              {selected && <Check size={10} className="text-white" strokeWidth={3} />}
            </div>
            <p className="text-white text-sm font-semibold leading-snug">{job.name}</p>
          </div>

          {/* Tags */}
          <div className="flex flex-wrap gap-1.5 mb-3 pl-6">
            {job.client && <Badge color={job.client.color}>{job.client.name}</Badge>}
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
              style={{ backgroundColor: `${sb.color}20`, color: sb.color }}
            >
              {sb.label}
            </span>
            {job.parent_job_id && (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold"
                style={{ backgroundColor: '#B7281826', color: '#E8897C' }}
                title="Cobrança de alteração sobre um job já fechado"
              >
                ALT
              </span>
            )}
          </div>

          {job.parent_job_id && original && (
            <p className="text-xs pl-6 mb-2 truncate" style={{ color: '#777' }}>
              alteração de {original.name}
            </p>
          )}
          {alteracoes.length > 0 && (
            <p className="text-xs pl-6 mb-2" style={{ color: '#059669' }}>
              ↳ {alteracoes.length === 1 ? '1 alteração' : `${alteracoes.length} alterações`} · + {formatCurrency(valorDasAlteracoes)}
            </p>
          )}

          {/* Info row */}
          <div className="flex items-center justify-between pl-6">
            <div className="flex items-center gap-3 text-xs" style={{ color: '#888' }}>
              {job.type === 'pacote' ? (
                <span className="flex items-center gap-1" style={{ color: value > 0 ? '#059669' : '#888' }}>
                  <Package size={11} />{getPackTag(job)}
                </span>
              ) : (
                <>
                  <span>{getMonthName(job.period_month)}/{job.period_year}</span>
                  {job.type === 'hora' ? (
                    <span className="flex items-center gap-1"><Clock size={11} />{formatarHoras(job.hours)}</span>
                  ) : (
                    <span className="flex items-center gap-1"><DollarSign size={11} />Fechado</span>
                  )}
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              {commentCount > 0 && (
                <span className="flex items-center gap-0.5 text-zinc-500 text-xs" title={`${commentCount} comentário${commentCount !== 1 ? 's' : ''}`}>
                  <MessageSquare size={11} />{commentCount}
                </span>
              )}
              {value > 0 && (
                <span className="text-xs font-bold text-white">{formatCurrency(value)}</span>
              )}
              <div className="flex items-center gap-1">
                {job.clickup_url && (
                  <a
                    href={job.clickup_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="text-zinc-500 hover:text-white transition-colors"
                  >
                    <ExternalLink size={12} />
                  </a>
                )}
                <button
                  onClick={e => { e.stopPropagation(); onAlteracao(job) }}
                  className="text-zinc-600 hover:text-amber-500 transition-colors p-0.5 rounded"
                  title="Cobrar alteração deste job"
                >
                  <GitBranch size={12} />
                </button>
                <button
                  onClick={e => { e.stopPropagation(); onDelete(job.id) }}
                  className="text-zinc-600 hover:text-red-500 transition-colors p-0.5 rounded"
                  title="Excluir job"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Draggable>
  )
}

// -------- Main --------
export default function KanbanPage() {
  const [jobs, setJobs] = useState<JobWithClient[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  const [modos, setModos] = useState<ModosPorColuna>(() => lerModos(null))

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Edit modal
  const [editModal, setEditModal] = useState(false)
  const [editingJob, setEditingJob] = useState<JobWithClient | null>(null)
  const [form, setForm] = useState<JobForm>(emptyForm())
  const [saving, setSaving] = useState(false)

  // Comentários e links do pacote (carregados sob demanda ao abrir o modal)
  const [comments, setComments] = useState<JobComment[]>([])
  const [commentText, setCommentText] = useState('')
  const [packItems, setPackItems] = useState<PackItem[]>([])
  const [newPackLink, setNewPackLink] = useState('')
  const [addingPackLink, setAddingPackLink] = useState(false)

  // ClickUp config modal
  const [cuModal, setCuModal] = useState(false)
  const [cuLists, setCuLists] = useState<{ id: string; name: string; space: string; folder?: string }[]>([])
  const [selectedLists, setSelectedLists] = useState<string[]>([])
  const [loadingLists, setLoadingLists] = useState(false)

  // ClickUp staging modal
  const [stageModal, setStageModal] = useState(false)
  const [stageTasks, setStageTasks] = useState<{ name: string; url: string; client_id: string; selected: boolean }[]>([])

  // Import by link
  const [linkModal, setLinkModal] = useState(false)
  const [linkInput, setLinkInput] = useState('')
  const [linkLoading, setLinkLoading] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setModos(lerModos(window.localStorage.getItem(CHAVE_DOS_MODOS)))
    const [jobsRes, clientsRes, settingsRes] = await Promise.all([
      supabase.from('jobs').select('*, client:clients(*), job_comments(count)').is('deleted_at', null).order('created_at', { ascending: false }),
      supabase.from('clients').select('*').order('name'),
      supabase.from('settings').select('*').limit(1).single(),
    ])
    if (jobsRes.data) setJobs(jobsRes.data as JobWithClient[])
    if (clientsRes.data) setClients(clientsRes.data)
    if (settingsRes.data) {
      setSettings(settingsRes.data)
      if (settingsRes.data.clickup_list_ids) {
        setSelectedLists(settingsRes.data.clickup_list_ids.split(',').filter(Boolean))
      }
    }
    setLoading(false)
  }, [])

  useEffect(() => { loadData() }, [loadData])

  function colJobs(col: ColKey) {
    const ss = COLUMNS[col].statuses as readonly string[]
    return ordenarColuna(jobs.filter(j => ss.includes(j.status)), modos[col])
  }

  function mudarModo(col: ColKey, modo: ModoDeOrdem) {
    const proximos = { ...modos, [col]: modo }
    setModos(proximos)
    window.localStorage.setItem(CHAVE_DOS_MODOS, JSON.stringify(proximos))
  }

  // Grava a ordem que ficou na tela depois de um arrasto.
  async function salvarOrdem(coluna: JobWithClient[]) {
    if (!coluna.every(temPosicao)) {
      toast.error('Para salvar a ordem, rode o arquivo supabase-kanban-ordem.sql no Supabase.')
      return
    }
    const mudancas = posicoesAlteradas(coluna)
    const novas = new Map(mudancas.map(m => [m.id, m.kanban_position]))
    setJobs(prev => prev.map(j => novas.has(j.id) ? { ...j, kanban_position: novas.get(j.id) } : j))
    const respostas = await Promise.all(
      mudancas.map(m => supabase.from('jobs').update({ kanban_position: m.kanban_position }).eq('id', m.id))
    )
    const falha = respostas.find(r => r.error)?.error
    if (falha) {
      toast.error(descreverFalha('Não foi possível salvar a ordem', falha))
      loadData()
    }
  }

  function jobCol(job: JobWithClient): ColKey {
    for (const [k, c] of Object.entries(COLUMNS)) {
      if ((c.statuses as readonly string[]).includes(job.status)) return k as ColKey
    }
    return 'backlog'
  }

  function toggleSelect(id: string, value: boolean) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (value) next.add(id); else next.delete(id)
      return next
    })
  }

  function toggleSelectAll(col: ColKey) {
    const ids = colJobs(col).map(j => j.id)
    const allSelected = ids.length > 0 && ids.every(id => selectedIds.has(id))
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (allSelected) ids.forEach(id => next.delete(id))
      else ids.forEach(id => next.add(id))
      return next
    })
  }

  async function bulkMove(targetCol: ColKey) {
    if (!selectedIds.size) return
    const newStatus = COLUMNS[targetCol].targetStatus
    const movidos = jobs
      .filter(j => selectedIds.has(j.id))
      .map(j => ({ job: j, statusAnterior: j.status }))
    const ids = movidos.map(m => m.job.id)
    if (!ids.length) return
    // Quem já estava na coluna de destino não perde o lugar.
    const idsQueMudam = movidos.filter(m => m.statusAnterior !== newStatus).map(m => m.job.id)
    const chegada = chegadaNaColuna(movidos[0].job)
    setJobs(prev => prev.map(j => idsQueMudam.includes(j.id) ? { ...j, ...chegada, status: newStatus } : j))
    setSelectedIds(new Set())
    const { error } = await supabase.from('jobs').update({ status: newStatus, ...chegada }).in('id', idsQueMudam)
    if (error) {
      toast.error(descreverFalha('Não foi possível mover os jobs', error))
      loadData()
      return
    }
    toast.success(`${ids.length} job${ids.length !== 1 ? 's' : ''} movido${ids.length !== 1 ? 's' : ''} para ${COLUMNS[targetCol].label}`)
    notifyPush('Jobs atualizados', `${ids.length} job${ids.length !== 1 ? 's' : ''} movido${ids.length !== 1 ? 's' : ''} para ${COLUMNS[targetCol].label}`)
    await aplicarNoFinanceiro(movidos, newStatus, false)
  }

  async function onDragEnd(result: DropResult) {
    const { source, destination, draggableId } = result
    if (!destination) return
    const dest = destination.droppableId as ColKey
    const job = jobs.find(j => j.id === draggableId)
    if (!job) return

    if (jobCol(job) === dest) {
      if (source.index === destination.index) return
      const coluna = moverNaLista(colJobs(dest), job, destination.index)
      // Arrastar numa coluna ordenada parte do que está na tela e volta ao modo livre.
      if (modos[dest] !== 'manual') mudarModo(dest, 'manual')
      await salvarOrdem(coluna)
      return
    }

    const newStatus = COLUMNS[dest].targetStatus
    const statusAnterior = job.status
    const chegada = chegadaNaColuna(job)
    const movido = { ...job, ...chegada, status: newStatus }
    const coluna = moverNaLista(colJobs(dest), movido, destination.index)
    setJobs(prev => prev.map(j => j.id === draggableId ? movido : j))
    const { error } = await supabase.from('jobs').update({ status: newStatus, ...chegada }).eq('id', draggableId)
    if (error) {
      toast.error(descreverFalha('Não foi possível mover o job', error))
      loadData()
      return
    }
    toast.success(`Movido para ${COLUMNS[dest].label}`)
    notifyPush('Job atualizado', `"${job.name}" movido para ${COLUMNS[dest].label}`)
    // No modo livre o card fica onde foi solto; nos outros, a ordenação decide.
    // A ordem vai junto com o Financeiro, que não pode esperar por ela.
    await Promise.all([
      aplicarNoFinanceiro([{ job, statusAnterior }], newStatus, true),
      temPosicao(job) && modos[dest] === 'manual' ? salvarOrdem(coluna) : null,
    ])
  }

  // Cobrar alteracao: abre o formulario de job novo ja preenchido como
  // alteracao do original. O original nao e tocado. A arvore e sempre de um
  // nivel: alteracao de alteracao fica pendurada no mesmo original.
  function openAlteracao(original: JobWithClient) {
    const raizId = original.parent_job_id || original.id
    const raiz = jobs.find(j => j.id === raizId) ?? original
    const existentes = jobs.filter(j => j.parent_job_id === raizId).length
    setEditingJob(null)
    setForm({
      ...emptyForm('concluido'),
      name: proximoNomeDeAlteracao(raiz.name, existentes),
      client_id: raiz.client_id,
      clickup_url: raiz.clickup_url || '',
      hourly_rate: (settings?.hourly_rate ?? 40).toString(),
      period_month: new Date().getMonth() + 1,
      period_year: CURRENT_YEAR,
      parent_job_id: raizId,
    })
    setComments([])
    setPackItems([])
    setEditModal(true)
  }

  async function openEdit(job: JobWithClient) {
    setEditingJob(job)
    setForm({
      name: job.name, client_id: job.client_id,
      period_month: job.period_month, period_year: job.period_year,
      type: job.type, hours: job.hours ? formatarHoras(job.hours) : '',
      hourly_rate: job.hourly_rate.toString(), fixed_value: job.fixed_value?.toString() || '',
      pack_total: (job.pack_total ?? 10).toString(),
      clickup_url: job.clickup_url || '', status: job.status, notes: job.notes || '',
      parent_job_id: job.parent_job_id || '',
    })
    setComments([])
    setPackItems([])
    setEditModal(true)

    const [commentsRes, packItemsRes] = await Promise.all([
      supabase.from('job_comments').select('*').eq('job_id', job.id).order('created_at', { ascending: false }),
      supabase.from('pack_items').select('*').eq('job_id', job.id).order('created_at'),
    ])
    if (commentsRes.data) setComments(commentsRes.data)
    if (packItemsRes.data) {
      setPackItems(packItemsRes.data)
      // Links salvos antes de existir o título: busca no ClickUp em segundo plano
      const filled = await fillMissingPackTitles(packItemsRes.data)
      setPackItems(prev => prev.map(p => filled.find(f => f.id === p.id) ?? p))
    }
  }

  async function addComment() {
    if (!editingJob) return
    const text = commentText.trim()
    if (!text) return
    const { data, error } = await supabase.from('job_comments').insert({ job_id: editingJob.id, text }).select().single()
    if (error) return toast.error('Erro ao adicionar comentário')
    setComments(prev => [data, ...prev])
    setCommentText('')
    loadData()
  }

  async function deleteComment(id: string) {
    const { error } = await supabase.from('job_comments').delete().eq('id', id)
    if (error) return toast.error('Erro ao remover comentário')
    setComments(prev => prev.filter(c => c.id !== id))
    loadData()
  }

  async function addPackLink() {
    if (!editingJob) return
    const url = newPackLink.trim()
    if (!url || addingPackLink) return
    setAddingPackLink(true)
    const title = await fetchClickUpTitle(url)
    const { data, error } = await supabase.from('pack_items').insert({ job_id: editingJob.id, url, title }).select().single()
    setAddingPackLink(false)
    if (error) return toast.error('Erro ao adicionar link')
    if (!title) toast('Título do ClickUp não encontrado — o link foi salvo mesmo assim.')
    const nextItems = [...packItems, data]
    setPackItems(nextItems)
    setNewPackLink('')
    await applyPackCount(nextItems.length)
  }

  async function removePackLink(id: string) {
    if (!editingJob) return
    const { error } = await supabase.from('pack_items').delete().eq('id', id)
    if (error) return toast.error('Erro ao remover link')
    const nextItems = packItems.filter(p => p.id !== id)
    setPackItems(nextItems)
    await applyPackCount(nextItems.length)
  }

  async function applyPackCount(count: number) {
    if (!editingJob) return
    const patch = computePackProgress(editingJob, count)
    const justCompleted = !!patch.completed_at && editingJob.completed_at !== patch.completed_at
    await supabase.from('jobs').update(patch).eq('id', editingJob.id)
    setEditingJob(prev => (prev ? { ...prev, ...patch } : prev))
    setForm(f => ({ ...f, period_month: patch.period_month, period_year: patch.period_year }))
    loadData()
    if (justCompleted) {
      toast.success('Pacote completo! 🎉')
      notifyPush('Pacote completo! 🎉', `"${editingJob.name}" atingiu ${patch.pack_delivered}/${editingJob.pack_total ?? 10} — entra no faturamento de ${getMonthName(patch.period_month)}/${patch.period_year}`)
    }
  }

  async function handleDelete(id: string) {
    const job = jobs.find(j => j.id === id)
    if (!confirm(textoDaExclusaoDeJob(job?.name || 'este job'))) return
    if (!(await enviarJobParaLixeira(id))) return
    toast.success('Job na lixeira. Dá para restaurar.')
    loadData()
  }

  async function handleSave() {
    if (!form.name.trim()) return toast.error('Informe o nome do job')
    if (!form.client_id) return toast.error('Selecione um cliente')
    setSaving(true)
    const isPacote = form.type === 'pacote'
    const periodMonth = Number(form.period_month)
    const periodYear = Number(form.period_year)
    const packPatch = isPacote
      ? computePackProgress(
          {
            pack_total: Number(form.pack_total) || 10,
            pack_delivered: editingJob?.pack_delivered ?? 0,
            completed_at: editingJob?.completed_at ?? null,
            period_month: periodMonth,
            period_year: periodYear,
          },
          packItems.length
        )
      : null
    const payload = {
      name: form.name.trim(), client_id: form.client_id,
      period_month: packPatch ? packPatch.period_month : periodMonth,
      period_year: packPatch ? packPatch.period_year : periodYear,
      type: form.type,
      hours: form.type === 'hora' ? interpretarHoras(form.hours) : null,
      hourly_rate: Number(form.hourly_rate) || 40,
      fixed_value: (form.type === 'fechado' || isPacote) ? (Number(form.fixed_value) || null) : null,
      pack_total: isPacote ? (Number(form.pack_total) || 10) : 10,
      pack_delivered: isPacote ? packPatch!.pack_delivered : 0,
      pack_origin_month: isPacote ? (editingJob?.pack_origin_month ?? periodMonth) : null,
      pack_origin_year: isPacote ? (editingJob?.pack_origin_year ?? periodYear) : null,
      completed_at: isPacote ? packPatch!.completed_at : null,
      clickup_url: form.clickup_url.trim() || null,
      status: form.status, notes: form.notes.trim() || null,
      parent_job_id: form.parent_job_id || null,
    }
    const statusChanged = editingJob && editingJob.status !== payload.status
    const statusAnterior = editingJob?.status ?? 'concluido'
    const valorAntigo = editingJob ? calculateJobValue(editingJob) : 0
    const packJustCompleted = isPacote && !!packPatch!.completed_at && editingJob?.completed_at !== packPatch!.completed_at
    const chegada = statusChanged ? chegadaNaColuna(editingJob) : {}
    const { data: salvo, error } = editingJob
      ? await supabase.from('jobs').update({ ...payload, ...chegada }).eq('id', editingJob.id).select().single()
      : await supabase.from('jobs').insert(payload).select().single()
    if (error) toast.error(descreverFalha('Não foi possível salvar o job', error))
    else {
      toast.success('Job salvo!')
      setEditModal(false)
      loadData()
      // O seletor de status do modal muda o mesmo dado que o arrasto do card:
      // o Financeiro precisa acompanhar pelos dois caminhos.
      const jobSalvo = salvo as Job | null
      if (jobSalvo?.id) {
        if (!editingJob || statusChanged) {
          await aplicarNoFinanceiro([{ job: jobSalvo, statusAnterior }], payload.status, true)
        } else if (payload.status === 'pago') {
          await acertarValorNoFinanceiro(jobSalvo, valorAntigo)
        }
      }
      if (statusChanged) {
        notifyPush('Job atualizado', `"${payload.name}" mudou para ${STATUS_BADGE[payload.status]?.label || payload.status}`)
      }
      if (packJustCompleted) {
        notifyPush('Pacote completo! 🎉', `"${payload.name}" atingiu ${payload.pack_delivered}/${payload.pack_total} — entra no faturamento de ${getMonthName(payload.period_month)}/${payload.period_year}`)
      }
    }
    setSaving(false)
  }

  async function loadCuLists() {
    const token = settings?.clickup_token
    if (!token) return toast.error('Token do ClickUp não configurado. Vá em Configurações.')
    setLoadingLists(true)
    try {
      const r1 = await fetch(`/api/clickup?action=teams&token=${encodeURIComponent(token)}`)
      const d1 = await r1.json()
      if (!r1.ok) throw new Error(d1.error)
      const team = d1.teams?.[0]
      if (!team) throw new Error('Nenhum workspace encontrado')
      const r2 = await fetch(`/api/clickup?action=lists&token=${encodeURIComponent(token)}&teamId=${team.id}`)
      const d2 = await r2.json()
      if (!r2.ok) throw new Error(d2.error)
      setCuLists(d2.lists || [])
    } catch (e: any) {
      toast.error(e.message)
    }
    setLoadingLists(false)
  }

  function openCuConfig() {
    setCuModal(true)
    loadCuLists()
  }

  async function saveLists() {
    if (!settings) return
    await supabase.from('settings').update({ clickup_list_ids: selectedLists.join(',') }).eq('id', settings.id)
    toast.success('Listas salvas!')
    setCuModal(false)
    loadData()
  }

  async function syncClickUp() {
    const token = settings?.clickup_token
    if (!token) return toast.error('Token do ClickUp não configurado. Vá em Configurações.')
    if (!selectedLists.length) { openCuConfig(); return }
    setSyncing(true)
    try {
      const res = await fetch(`/api/clickup?action=tasks&token=${encodeURIComponent(token)}&listIds=${selectedLists.join(',')}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      const tasks: { name: string; url: string }[] = data.tasks || []
      if (!tasks.length) { toast('Nenhuma tarefa em APROVAÇÃO'); setSyncing(false); return }
      // So os jobs originais travam a importacao: alteracoes herdam a mesma URL
      // do ClickUp e nao podem fazer o card sumir da sincronizacao.
      const existingUrls = new Set(jobs.filter(j => !j.parent_job_id).map(j => j.clickup_url).filter(Boolean))
      const newTasks = tasks.filter(t => !existingUrls.has(t.url))
      if (!newTasks.length) { toast('Todas as tarefas já foram importadas'); setSyncing(false); return }
      setStageTasks(newTasks.map(t => ({ name: t.name, url: t.url, client_id: clients[0]?.id || '', selected: true })))
      setStageModal(true)
    } catch (e: any) {
      toast.error(e.message)
    }
    setSyncing(false)
  }

  async function importByLink() {
    const token = settings?.clickup_token
    if (!token) return toast.error('Token do ClickUp não configurado. Vá em Configurações.')
    if (!linkInput.trim()) return toast.error('Cole a URL do card')
    setLinkLoading(true)
    try {
      const res = await fetch(`/api/clickup?action=task&token=${encodeURIComponent(token)}&url=${encodeURIComponent(linkInput.trim())}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      const task = data.task
      const jaImportado = jobs.find(j => j.clickup_url === task.url && !j.parent_job_id)
      if (jaImportado) {
        setLinkLoading(false)
        const querCobrarAlteracao = confirm(
          `Este card já está no Kanban como "${jaImportado.name}".\n\n` +
          'Quer cobrar uma alteração sobre ele? O job original não muda: a alteração entra como uma cobrança à parte, com valor próprio.'
        )
        if (querCobrarAlteracao) {
          setLinkModal(false)
          setLinkInput('')
          openAlteracao(jaImportado)
        }
        return
      }
      setStageTasks([{ name: task.name, url: task.url, client_id: clients[0]?.id || '', selected: true }])
      setStageModal(true)
      setLinkModal(false)
      setLinkInput('')
    } catch (e: any) {
      toast.error(e.message || 'Erro ao buscar o card')
    }
    setLinkLoading(false)
  }

  async function confirmImport() {
    const selected = stageTasks.filter(t => t.selected)
    if (!selected.length) return toast.error('Selecione ao menos um job para importar')
    if (selected.some(t => !t.client_id)) return toast.error('Atribua um cliente a todos os jobs selecionados')
    const inserts = selected.map(t => ({
      name: t.name, clickup_url: t.url, client_id: t.client_id,
      status: 'concluido', period_month: new Date().getMonth() + 1, period_year: CURRENT_YEAR,
      type: 'fechado' as const, hourly_rate: settings?.hourly_rate || 40,
    }))
    const { error } = await supabase.from('jobs').insert(inserts)
    if (error) return toast.error(descreverFalha('Não foi possível importar', error))
    toast.success(`${inserts.length} job${inserts.length !== 1 ? 's' : ''} importado${inserts.length !== 1 ? 's' : ''}!`)
    setStageModal(false)
    loadData()
  }

  const totalByCol = (col: ColKey) => colJobs(col).reduce((s, j) => s + calculateJobValue(j), 0)

  return (
    <div className="p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Kanban</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Arraste os cards ou selecione para mover em grupo</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openCuConfig}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Configurar listas do ClickUp"
          >
            <Settings2 size={18} />
          </button>
          <Button onClick={() => setLinkModal(true)} variant="outline">
            <Link size={15} /> Importar por link
          </Button>
          <Button onClick={syncClickUp} disabled={syncing} variant="outline">
            <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Sincronizando...' : 'Sincronizar ClickUp'}
          </Button>
        </div>
      </div>

      {/* Board */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-zinc-500">Carregando...</div>
      ) : (
        <>
          <DragDropContext onDragEnd={onDragEnd}>
            <div className="flex gap-4 flex-1 overflow-x-auto pb-2">
              {(Object.entries(COLUMNS) as [ColKey, typeof COLUMNS[ColKey]][]).map(([key, col]) => {
                const colItems = colJobs(key)
                const total = totalByCol(key)
                const allColSelected = colItems.length > 0 && colItems.every(j => selectedIds.has(j.id))
                const someColSelected = colItems.some(j => selectedIds.has(j.id))
                return (
                  <div key={key} className="flex flex-col w-80 shrink-0">
                    {/* Column header */}
                    <div
                      className="flex items-center justify-between px-4 py-3 rounded-t-xl"
                      style={{ backgroundColor: `${col.accent}22`, borderBottom: `2px solid ${col.accent}` }}
                    >
                      <div className="flex items-center gap-2">
                        {/* Select-all checkbox */}
                        <div
                          onClick={() => toggleSelectAll(key)}
                          className="w-4 h-4 rounded flex items-center justify-center cursor-pointer transition-all shrink-0"
                          title={allColSelected ? 'Desmarcar todos' : 'Selecionar todos'}
                          style={{
                            backgroundColor: allColSelected ? col.accent : someColSelected ? `${col.accent}55` : 'transparent',
                            border: `1.5px solid ${allColSelected || someColSelected ? col.accent : '#555'}`,
                          }}
                        >
                          {allColSelected && <Check size={10} className="text-white" strokeWidth={3} />}
                          {!allColSelected && someColSelected && <div className="w-2 h-0.5 rounded" style={{ backgroundColor: col.accent }} />}
                        </div>
                        <span className="text-white font-semibold text-sm">{col.label}</span>
                        <span
                          className="text-xs font-bold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: `${col.accent}33`, color: col.accent }}
                        >
                          {colItems.length}
                        </span>
                      </div>
                      {total > 0 && (
                        <span className="text-xs font-medium" style={{ color: col.accent }}>
                          {formatCurrency(total)}
                        </span>
                      )}
                    </div>

                    <label
                      className="flex items-center gap-2 px-3 py-1.5 text-xs"
                      style={{ backgroundColor: '#161616', border: '1px solid #222', borderTop: 'none', color: '#888' }}
                    >
                      Organizar
                      <select
                        value={modos[key]}
                        onChange={e => mudarModo(key, e.target.value as ModoDeOrdem)}
                        className="flex-1 rounded-md px-2 py-1 text-xs text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-red-700"
                        style={{ backgroundColor: '#1E1E1E', border: '1px solid #2E2E2E' }}
                      >
                        {MODOS_DE_ORDEM.map(m => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
                      </select>
                    </label>

                    {/* Droppable */}
                    <Droppable droppableId={key}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className="flex-1 p-2 rounded-b-xl min-h-32 overflow-y-auto"
                          style={{
                            backgroundColor: snapshot.isDraggingOver ? '#1F1F1F' : '#161616',
                            border: `1px solid ${snapshot.isDraggingOver ? col.accent : '#222'}`,
                            borderTop: 'none',
                            transition: 'background-color 0.15s',
                            maxHeight: 'calc(100vh - 300px)',
                          }}
                        >
                          {colItems.length === 0 && !snapshot.isDraggingOver && (
                            <p className="text-center text-zinc-600 text-xs py-8">Sem jobs aqui</p>
                          )}
                          {colItems.map((job, index) => (
                            <JobCard
                              key={job.id}
                              job={job}
                              index={index}
                              onEdit={openEdit}
                              onDelete={handleDelete}
                              selected={selectedIds.has(job.id)}
                              onSelect={toggleSelect}
                              original={job.parent_job_id ? jobs.find(j => j.id === job.parent_job_id) : undefined}
                              alteracoes={jobs.filter(j => j.parent_job_id === job.id)}
                              onAlteracao={openAlteracao}
                            />
                          ))}
                          {provided.placeholder}
                        </div>
                      )}
                    </Droppable>
                  </div>
                )
              })}
            </div>
          </DragDropContext>

          {/* Bulk action bar */}
          {selectedIds.size > 0 && (
            <div
              className="flex items-center gap-3 px-4 py-3 rounded-xl mt-3 shrink-0"
              style={{ backgroundColor: '#1C1C1C', border: '1px solid #2E2E2E' }}
            >
              <span className="text-white text-sm font-semibold">
                {selectedIds.size} selecionado{selectedIds.size !== 1 ? 's' : ''}
              </span>
              <span style={{ color: '#333' }}>|</span>
              <span className="text-zinc-400 text-sm">Mover para:</span>
              {(Object.entries(COLUMNS) as [ColKey, typeof COLUMNS[ColKey]][]).map(([key, col]) => (
                <button
                  key={key}
                  onClick={() => bulkMove(key)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-opacity hover:opacity-80"
                  style={{
                    backgroundColor: `${col.accent}25`,
                    color: col.accent,
                    border: `1px solid ${col.accent}55`,
                  }}
                >
                  {col.label}
                </button>
              ))}
              <button
                onClick={() => setSelectedIds(new Set())}
                className="ml-auto flex items-center gap-1 text-xs transition-colors"
                style={{ color: '#666' }}
                onMouseEnter={e => (e.currentTarget.style.color = '#aaa')}
                onMouseLeave={e => (e.currentTarget.style.color = '#666')}
              >
                <X size={13} /> Cancelar seleção
              </button>
            </div>
          )}
        </>
      )}

      {/* ---- Edit Modal ---- */}
      <Modal open={editModal} onClose={() => setEditModal(false)} title={editingJob ? 'Editar Job' : form.parent_job_id ? 'Cobrar alteração' : 'Novo Job'} className="max-w-2xl">
        <div className="space-y-4">
          {form.parent_job_id && (
            <div className="rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: '#B7281814', border: '1px solid #B7281840', color: '#E8897C' }}>
              Cobrança de alteração sobre <strong>{jobs.find(j => j.id === form.parent_job_id)?.name ?? 'o job original'}</strong>. O job original não muda — esta é uma cobrança à parte, com valor próprio.
            </div>
          )}
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Nome do Job *</label>
            <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Nome do job" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Cliente *</label>
              <Select value={form.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))}>
                <option value="">Selecionar cliente</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Status</label>
              <Select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                <option value="concluido">Backlog</option>
                <option value="faturado">Faturado</option>
                <option value="pago">Pago</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Mês</label>
              <Select value={form.period_month} onChange={e => setForm(f => ({ ...f, period_month: Number(e.target.value) }))}>
                {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </Select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Ano</label>
              <Select value={form.period_year} onChange={e => setForm(f => ({ ...f, period_year: Number(e.target.value) }))}>
                {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-2 block">Tipo de cobrança</label>
            <div className="flex gap-2">
              {(['hora', 'fechado', 'pacote'] as const).map(t => (
                <button key={t} type="button" onClick={() => setForm(f => ({ ...f, type: t }))}
                  className="flex-1 py-2 rounded-lg text-sm border transition-colors"
                  style={form.type === t
                    ? { borderColor: '#B72818', backgroundColor: '#B7281820', color: '#E5321E' }
                    : { borderColor: '#3A3A3A', color: '#888' }}>
                  {t === 'hora' ? 'Por hora' : t === 'fechado' ? 'Valor fechado' : 'Pacote'}
                </button>
              ))}
            </div>
          </div>
          {form.type === 'hora' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Horas</label>
                <Input type="text" inputMode="text" placeholder="1h30" value={form.hours} onChange={e => setForm(f => ({ ...f, hours: e.target.value }))} />
                <p className="text-[11px] mt-1" style={{ color: form.hours && interpretarHoras(form.hours) === null ? '#E8897C' : '#666' }}>
                  {form.hours && interpretarHoras(form.hours) === null
                    ? 'Não entendi. Escreva 1h30, 1:30 ou 90min.'
                    : 'Escreva 1h30, 1:30 ou 90min.'}
                </p>
              </div>
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Valor/hora (R$)</label>
                <Input type="number" placeholder="40" value={form.hourly_rate} onChange={e => setForm(f => ({ ...f, hourly_rate: e.target.value }))} />
              </div>
            </div>
          )}
          {form.type === 'fechado' && (
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Valor fixo (R$)</label>
              <Input type="number" placeholder="0,00" value={form.fixed_value} onChange={e => setForm(f => ({ ...f, fixed_value: e.target.value }))} />
            </div>
          )}
          {form.type === 'pacote' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Valor do pacote (R$)</label>
                  <Input type="number" placeholder="150,00" value={form.fixed_value} onChange={e => setForm(f => ({ ...f, fixed_value: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Qtd. de conteúdos</label>
                  <Input type="number" placeholder="10" value={form.pack_total} onChange={e => setForm(f => ({ ...f, pack_total: e.target.value }))} />
                </div>
              </div>
              <p className="text-zinc-500 text-xs">
                Mês/Ano acima marca a origem do pacote (tag fixa). Ao completar a quantidade total
                de links abaixo, o valor passa a contar no faturamento do mês em que isso acontecer.
              </p>

              <div>
                <label className="text-xs text-zinc-400 mb-1 block">
                  Links dos conteúdos ({packItems.length}/{form.pack_total || 10})
                </label>
                {!editingJob && (
                  <p className="text-zinc-500 text-xs">Salve o job primeiro pra poder adicionar os links.</p>
                )}
                {editingJob && (
                  <>
                    <div className="space-y-1.5 mb-2">
                      {packItems.map((item, i) => (
                        <div key={item.id} className="flex items-center gap-2 rounded-lg px-3 py-1.5" style={{ backgroundColor: '#1E1E1E', border: '1px solid #2E2E2E' }}>
                          <span className="text-zinc-500 text-xs w-5 shrink-0">{i + 1}.</span>
                          <a href={item.url} target="_blank" rel="noopener noreferrer" title={item.url} className="text-red-400 text-xs truncate flex-1 hover:underline">
                            {item.title || item.url}
                          </a>
                          <button onClick={() => removePackLink(item.id)} className="text-zinc-500 hover:text-red-400 shrink-0">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                      {packItems.length === 0 && (
                        <p className="text-zinc-600 text-xs">Nenhum link adicionado ainda.</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="https://app.clickup.com/..."
                        value={newPackLink}
                        onChange={e => setNewPackLink(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPackLink() } }}
                      />
                      <Button type="button" variant="outline" onClick={addPackLink} disabled={addingPackLink}>
                        <Link size={14} /> {addingPackLink ? 'Buscando...' : 'Adicionar'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Link ClickUp</label>
            <Input placeholder="https://app.clickup.com/..." value={form.clickup_url} onChange={e => setForm(f => ({ ...f, clickup_url: e.target.value }))} />
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 flex items-center gap-1.5">
              <MessageSquare size={12} /> Comentários
            </label>
            {!editingJob && (
              <p className="text-zinc-500 text-xs">Salve o job primeiro pra poder adicionar comentários.</p>
            )}
            {editingJob && (
              <>
                <div className="flex gap-2 mb-2">
                  <textarea
                    rows={2}
                    placeholder="Escreva um comentário..."
                    value={commentText}
                    onChange={e => setCommentText(e.target.value)}
                    className="flex w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-red-700 resize-none"
                  />
                  <Button type="button" variant="outline" onClick={addComment} className="self-end shrink-0">
                    <Check size={14} />
                  </Button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {comments.map(c => (
                    <div key={c.id} className="rounded-lg px-3 py-2 group/comment" style={{ backgroundColor: '#1E1E1E', border: '1px solid #2E2E2E' }}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-zinc-200 text-xs whitespace-pre-wrap flex-1">{c.text}</p>
                        <button onClick={() => deleteComment(c.id)} className="text-zinc-600 hover:text-red-400 opacity-0 group-hover/comment:opacity-100 transition-opacity shrink-0">
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <p className="text-zinc-500 text-[10px] mt-1">{new Date(c.created_at).toLocaleString('pt-BR')}</p>
                    </div>
                  ))}
                  {comments.length === 0 && (
                    <p className="text-zinc-600 text-xs">Nenhum comentário ainda.</p>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setEditModal(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving}><Check size={16} />{saving ? 'Salvando...' : 'Salvar'}</Button>
          </div>
        </div>
      </Modal>

      {/* ---- Import by Link Modal ---- */}
      <Modal open={linkModal} onClose={() => { setLinkModal(false); setLinkInput('') }} title="Importar card por link" className="max-w-md">
        <div className="space-y-4">
          <p className="text-zinc-400 text-sm">Cole o link direto do card no ClickUp:</p>
          <Input
            placeholder="https://app.clickup.com/t/..."
            value={linkInput}
            onChange={e => setLinkInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') importByLink() }}
            autoFocus
          />
          <p className="text-zinc-600 text-xs">Abra o card no ClickUp → copie a URL do navegador</p>
          <div className="flex justify-end gap-3 pt-1">
            <Button variant="outline" onClick={() => { setLinkModal(false); setLinkInput('') }}>Cancelar</Button>
            <Button onClick={importByLink} disabled={linkLoading || !linkInput.trim()}>
              {linkLoading ? 'Buscando...' : <><Check size={15} /> Importar</>}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ---- ClickUp Config Modal ---- */}
      <Modal open={cuModal} onClose={() => setCuModal(false)} title="Configurar Listas do ClickUp" className="max-w-lg">
        <div className="space-y-4">
          {loadingLists ? (
            <p className="text-zinc-400 text-sm text-center py-6">Carregando listas do ClickUp...</p>
          ) : cuLists.length === 0 ? (
            <p className="text-zinc-500 text-sm text-center py-6">Nenhuma lista encontrada. Verifique o token em Configurações.</p>
          ) : (
            <>
              <p className="text-zinc-400 text-sm">Selecione as listas que serão sincronizadas:</p>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {cuLists.map(l => (
                  <label key={l.id} className="flex items-center gap-3 p-3 rounded-lg cursor-pointer hover:bg-zinc-800 transition-colors" style={{ border: '1px solid #2E2E2E' }}>
                    <input
                      type="checkbox"
                      checked={selectedLists.includes(l.id)}
                      onChange={e => setSelectedLists(prev =>
                        e.target.checked ? [...prev, l.id] : prev.filter(x => x !== l.id)
                      )}
                      className="accent-red-600 w-4 h-4"
                    />
                    <div>
                      <p className="text-white text-sm font-medium">{l.name}</p>
                      <p className="text-zinc-500 text-xs">{l.space}{l.folder ? ` › ${l.folder}` : ''}</p>
                    </div>
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setCuModal(false)}>Cancelar</Button>
            <Button onClick={saveLists} disabled={!selectedLists.length}><Check size={16} />Salvar seleção</Button>
          </div>
        </div>
      </Modal>

      {/* ---- Staging Modal ---- */}
      <Modal open={stageModal} onClose={() => setStageModal(false)} title="Importar do ClickUp" className="max-w-2xl">
        <div className="space-y-4">
          <p className="text-zinc-400 text-sm">Selecione as tarefas que deseja importar e atribua um cliente:</p>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {stageTasks.map((t, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-xl" style={{ backgroundColor: t.selected ? '#1A1A1A' : '#141414', border: `1px solid ${t.selected ? '#2E2E2E' : '#1e1e1e'}`, opacity: t.selected ? 1 : 0.5 }}>
                <input
                  type="checkbox"
                  checked={t.selected}
                  onChange={e => setStageTasks(prev => prev.map((x, j) => j === i ? { ...x, selected: e.target.checked } : x))}
                  style={{ width: 16, height: 16, accentColor: '#E5321E', cursor: 'pointer', flexShrink: 0 }}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-medium truncate">{t.name}</p>
                  {t.url && (
                    <a href={t.url} target="_blank" rel="noopener noreferrer" className="text-zinc-500 hover:text-white text-xs flex items-center gap-1 mt-0.5">
                      <ExternalLink size={10} /> ClickUp
                    </a>
                  )}
                </div>
                {t.selected && (
                  <Select
                    className="w-40"
                    value={t.client_id}
                    onChange={e => setStageTasks(prev => prev.map((x, j) => j === i ? { ...x, client_id: e.target.value } : x))}
                  >
                    <option value="">Cliente...</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setStageModal(false)}><X size={15} />Cancelar</Button>
            <Button onClick={confirmImport} disabled={!stageTasks.some(t => t.selected)}>
              <Check size={15} />Importar {stageTasks.filter(t => t.selected).length} job{stageTasks.filter(t => t.selected).length !== 1 ? 's' : ''}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
