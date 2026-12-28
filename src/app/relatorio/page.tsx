'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { Download, ExternalLink, QrCode, Link, Copy, Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { MultiSelect } from '@/components/ui/multi-select'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, getMonthName, calculateJobValue, getPackTag, MONTHS } from '@/lib/utils'
import { montarSnapshotDaFatura, snapshotsIguais } from '@/lib/fatura-snapshot'
import { formatarHoras } from '@/lib/horas'
import { descreverFalha } from '@/lib/erros'
import { descreverErroInesperado } from '@/lib/erros'
import type { Job, Client, Settings } from '@/types/database'
import toast from 'react-hot-toast'
import { notifyPush } from '@/lib/push'

const CURRENT_YEAR = new Date().getFullYear()

// Geometria do botão "Acessar fatura" dentro de public/capa-fatura.pdf.
// Valores medidos no próprio vetor da arte (o caminho vermelho começa em
// x=138 y=558 e mede 435x87 pt), não estimados por porcentagem. Origem no
// canto inferior esquerdo, que é a convenção do pdf-lib.
const CAPA_REF = { width: 1920, height: 1080 }
const BOTAO_FATURA = { x: 138, y: 558, width: 435, height: 87 }
const YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1]

interface JobWithClient extends Job { client?: Client }

export default function RelatorioPage() {
  const [jobs, setJobs] = useState<JobWithClient[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(new Date().getMonth() + 1)
  const [year, setYear] = useState(CURRENT_YEAR)
  // Lista vazia = sem filtro = todos os clientes.
  const [filterClients, setFilterClients] = useState<string[]>([])
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [faturaLink, setFaturaLink] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const qrRef = useRef<HTMLCanvasElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [jobsRes, clientsRes, settingsRes] = await Promise.all([
      supabase.from('jobs').select('*, client:clients(*)').is('deleted_at', null).order('created_at'),
      supabase.from('clients').select('*').order('name'),
      supabase.from('settings').select('*').limit(1).single(),
    ])
    if (jobsRes.data) setJobs(jobsRes.data as JobWithClient[])
    if (clientsRes.data) setClients(clientsRes.data)
    if (settingsRes.data) setSettings(settingsRes.data)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  // Gerar QR Code Pix quando settings carregarem
  useEffect(() => {
    if (!settings?.pix_key) return
    generatePixQr(settings.pix_key, totalValue, settings.company_name)
  }, [settings, month, year, filterClients, jobs])

  const filtered = jobs.filter(j => {
    if (j.period_month !== month || j.period_year !== year) return false
    if (filterClients.length > 0 && !filterClients.includes(j.client_id)) return false
    return true
  })

  const totalValue = filtered.reduce((sum, j) => sum + calculateJobValue(j), 0)

  // Nome que aparece na fatura e nas notificações.
  const nomeDaSelecao =
    filterClients.length === 0
      ? 'Todos os Clientes'
      : clients
          .filter(c => filterClients.includes(c.id))
          .map(c => c.name)
          .join(' + ') || 'Cliente'

  // Agrupar por cliente
  const byClient = clients
    .map(c => ({
      client: c,
      jobs: filtered.filter(j => j.client_id === c.id),
    }))
    .filter(g => g.jobs.length > 0)

  async function generatePixQr(pixKey: string, amount: number, name: string) {
    try {
      const QRCode = (await import('qrcode')).default
      const pixPayload = buildPixPayload(pixKey, amount, name)
      const url = await QRCode.toDataURL(pixPayload, { width: 200, margin: 1 })
      setQrDataUrl(url)
    } catch (e) {
      console.error('Falha ao gerar o QR Code do Pix', e)
      toast.error(descreverErroInesperado('Não foi possível gerar o QR Code do Pix', e))
    }
  }

  function buildPixPayload(key: string, amount: number, merchantName: string): string {
    const clean = (s: string) => s.replace(/[^\x20-\x7E]/g, '').substring(0, 25)
    const name = clean(merchantName) || 'AGENCIA JOTA'

    function tlv(id: string, value: string) {
      const len = value.length.toString().padStart(2, '0')
      return `${id}${len}${value}`
    }

    const merchantAccountInfo = tlv('00', 'BR.GOV.BCB.PIX') + tlv('01', key)
    const payload = [
      tlv('00', '01'),
      tlv('26', merchantAccountInfo),
      tlv('52', '0000'),
      tlv('53', '986'),
      ...(amount > 0 ? [tlv('54', amount.toFixed(2))] : []),
      tlv('58', 'BR'),
      tlv('59', name),
      tlv('60', 'SAO PAULO'),
      tlv('62', tlv('05', '***')),
    ].join('')

    // CRC16
    const crcInput = payload + '6304'
    let crc = 0xFFFF
    for (const char of crcInput) {
      crc ^= char.charCodeAt(0) << 8
      for (let i = 0; i < 8; i++) {
        crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      }
    }
    return payload + '6304' + (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')
  }

  /**
   * Devolve o token da fatura desta seleção (mês + ano + conjunto de
   * clientes), criando a fatura se ela ainda não existir. Em caso de erro
   * avisa na tela e devolve null: quem chama não deve seguir sem token.
   *
   * A comparação do conjunto é feita aqui no JavaScript, e não no banco,
   * porque [a, b] e [b, a] são a mesma seleção e o Postgres não as trata
   * como iguais numa comparação direta de arrays.
   */
  /**
   * Devolve o token da fatura desta seleção (mês + ano + conjunto de
   * clientes), congelando o conteúdo no momento em que ela é gerada.
   *
   * A fatura guarda o próprio conteúdo em `snapshot`. Antes ela não guardava
   * nada: a página montava a lista lendo os jobs na hora de abrir, então se um
   * job sumisse do banco a fatura passava a mostrar outra coisa — foi assim
   * que a fatura de outubro/2026 virou uma página em branco.
   *
   * Gerar de novo cria uma VERSÃO NOVA, com link novo, e marca a anterior como
   * substituída; o link que o cliente já tem continua mostrando o que ele
   * recebeu. Se nada mudou desde a última versão, devolve a mesma, para um
   * clique repetido não encher o Histórico de cópias idênticas.
   *
   * A comparação do conjunto de clientes é feita aqui no JavaScript, e não no
   * banco, porque [a, b] e [b, a] são a mesma seleção e o Postgres não as
   * trata como iguais numa comparação direta de arrays.
   */
  async function obterFatura(): Promise<{ token: string; isNew: boolean } | null> {
    const selecao = [...filterClients].sort()

    const { data: faturas, error } = await supabase
      .from('invoices')
      .select('id, token, client_id, client_ids, snapshot, substituida_por')
      .eq('month', month)
      .eq('year', year)
      .order('created_at', { ascending: false })

    if (error) {
      toast.error(descreverFalha('Não foi possível buscar a fatura', error))
      return null
    }

    const mesmaSelecao = (f: { client_id: string | null; client_ids: string[] | null }) => {
      // Faturas criadas antes da seleção múltipla só têm client_id.
      const lista = f.client_ids?.length
        ? [...f.client_ids].sort()
        : f.client_id ? [f.client_id] : []
      return lista.length === selecao.length && lista.every((id, i) => id === selecao[i])
    }

    // Os itens de pacote não vêm na consulta da tela, e a fatura os mostra.
    const idsDosJobs = filtered.map(j => j.id)
    const { data: itens, error: erroItens } = idsDosJobs.length
      ? await supabase.from('pack_items').select('job_id, title, url').in('job_id', idsDosJobs)
      : { data: [], error: null }
    if (erroItens) {
      toast.error(descreverFalha('Não foi possível ler os itens dos pacotes', erroItens))
      return null
    }
    const itensPorJob = new Map<string, { title?: string | null; url: string }[]>()
    for (const item of itens || []) {
      const lista = itensPorJob.get(item.job_id) || []
      lista.push({ title: item.title, url: item.url })
      itensPorJob.set(item.job_id, lista)
    }

    const snapshot = montarSnapshotDaFatura(
      filtered.map(j => ({ ...j, pack_items: itensPorJob.get(j.id) || [] })) as never,
      new Date()
    )

    // Versão mais recente desta seleção que ainda não foi substituída.
    const atual = faturas?.filter(mesmaSelecao).find(f => !f.substituida_por)

    if (atual?.token && snapshotsIguais(atual.snapshot as never, snapshot)) {
      return { token: atual.token, isNew: false }
    }

    const { data: nova, error: erroInsert } = await supabase
      .from('invoices')
      .insert({
        // client_id segue preenchido quando há um cliente só, para não
        // quebrar as faturas antigas nem quem ainda leia essa coluna.
        client_id: selecao.length === 1 ? selecao[0] : null,
        client_ids: selecao.length > 0 ? selecao : null,
        month,
        year,
        snapshot,
        total: snapshot.total,
      })
      .select('id, token')
      .single()

    if (erroInsert) {
      toast.error(descreverFalha('Não foi possível gerar o link da fatura', erroInsert))
      return null
    }
    if (!nova?.token) {
      toast.error('Não foi possível obter o link da fatura.')
      return null
    }

    // A anterior continua abrindo, marcada como substituída.
    if (atual?.id) {
      const { error: erroMarca } = await supabase
        .from('invoices').update({ substituida_por: nova.id }).eq('id', atual.id)
      if (erroMarca) {
        toast.error(descreverFalha('A fatura nova foi criada, mas a anterior não foi marcada', erroMarca))
      }
    }

    return { token: nova.token, isNew: true }
  }

  async function gerarLink() {
    if (filtered.length === 0) return toast.error('Nenhum job neste período')
    try {
      const fatura = await obterFatura()
      if (!fatura) return

      setFaturaLink(`${window.location.origin}/fatura/${fatura.token}`)
      toast.success('Link gerado!')
      if (fatura.isNew) {
        notifyPush('Fatura gerada', `Nova fatura de ${getMonthName(month)}/${year} — ${nomeDaSelecao}`)
      }
    } catch (e) {
      toast.error('Erro: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  async function exportPDF() {
    if (filtered.length === 0) return toast.error('Nenhum job para exportar')
    try {
      // Sem token não há link, e o PDF sairia com o botão morto. Parar
      // aqui é melhor do que entregar ao cliente uma capa que não abre.
      const fatura = await obterFatura()
      if (!fatura) {
        toast.error('PDF não gerado: a fatura não tem link.')
        return
      }

      const faturaUrl = `${window.location.origin}/fatura/${fatura.token}`
      if (fatura.isNew) {
        notifyPush('Fatura gerada', `Nova fatura de ${getMonthName(month)}/${year} — ${nomeDaSelecao}`)
      }
      // Mostrar link na tela para fácil acesso
      toast(() => (
        <div>
          <p style={{ marginBottom: 4, fontWeight: 600 }}>Link da fatura gerado:</p>
          <a href={faturaUrl} target="_blank" rel="noopener noreferrer"
            style={{ color: '#E5321E', fontSize: 12, wordBreak: 'break-all' }}>
            {faturaUrl}
          </a>
        </div>
      ), { duration: 15000 })

      const { PDFDocument, PDFName, PDFString } = await import('pdf-lib')

      const clientName = nomeDaSelecao

      // Carregar o PDF base (capa-fatura.pdf)
      const baseRes = await fetch('/capa-fatura.pdf')
      const baseBytes = await baseRes.arrayBuffer()
      const pdfDoc = await PDFDocument.load(baseBytes)
      const page = pdfDoc.getPage(0)
      const { width, height } = page.getSize()

      // Área clicável exatamente sobre o botão "Acessar fatura". Se a arte
      // base for trocada por outra de tamanho diferente, as coordenadas
      // acompanham proporcionalmente.
      if (faturaUrl) {
        const escalaX = width / CAPA_REF.width
        const escalaY = height / CAPA_REF.height
        const btnX = BOTAO_FATURA.x * escalaX
        const btnY = BOTAO_FATURA.y * escalaY
        const btnW = BOTAO_FATURA.width * escalaX
        const btnH = BOTAO_FATURA.height * escalaY

        const linkDict = pdfDoc.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [btnX, btnY, btnX + btnW, btnY + btnH],
          Border: [0, 0, 0],
          A: pdfDoc.context.obj({
            Type: 'Action',
            S: 'URI',
            URI: PDFString.of(faturaUrl),
          }),
        })
        const linkRef = pdfDoc.context.register(linkDict)
        const annots = pdfDoc.context.obj([linkRef])
        page.node.set(PDFName.of('Annots'), annots)
      }

      const pdfBytes = await pdfDoc.save()
      const blob = new Blob([pdfBytes as unknown as ArrayBuffer], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `fatura-${clientName.toLowerCase().replace(/\s+/g, '-')}-${getMonthName(month).toLowerCase()}-${year}.pdf`
      a.click()
      URL.revokeObjectURL(url)

      if (faturaUrl) {
        toast.success('PDF exportado com link da fatura!')
      } else {
        toast.success('PDF exportado!')
      }
    } catch (e) {
      console.error('Falha ao gerar o PDF da fatura:', e)
      toast.error('Erro ao gerar PDF: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Relatório Mensal</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Exporte recibos com QR Code Pix</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={gerarLink} disabled={filtered.length === 0}>
            <Link size={16} /> Gerar Link
          </Button>
          <Button onClick={exportPDF} disabled={filtered.length === 0}>
            <Download size={16} /> Exportar PDF
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 mb-6">
        <Select className="w-36" value={month} onChange={e => setMonth(Number(e.target.value))}>
          {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
        </Select>
        <Select className="w-28" value={year} onChange={e => setYear(Number(e.target.value))}>
          {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
        </Select>
        <MultiSelect
          className="w-60"
          options={clients}
          selected={filterClients}
          onChange={setFilterClients}
          emptyLabel="Todos os clientes"
        />
      </div>

      {/* Link da fatura */}
      {faturaLink && (
        <div className="flex items-center gap-3 mb-4 bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3">
          <ExternalLink size={14} className="text-red-500 shrink-0" />
          <a href={faturaLink} target="_blank" rel="noopener noreferrer"
            className="text-red-400 text-sm hover:underline truncate flex-1">
            {faturaLink}
          </a>
          <button onClick={() => { navigator.clipboard.writeText(faturaLink); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
            className="text-zinc-400 hover:text-white shrink-0">
            {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
          </button>
        </div>
      )}

      {/* Preview do relatório */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        {/* Header do recibo */}
        <div className="px-6 py-5" style={{ backgroundColor: '#B72818' }}>
          <p className="text-white/80 text-sm">
            Relatório de Jobs — {getMonthName(month)}/{year}
          </p>
        </div>

        {/* Tabela de jobs */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="text-left px-5 py-3 text-zinc-400 font-medium">Job</th>
                <th className="text-left px-4 py-3 text-zinc-400 font-medium">Cliente</th>
                <th className="text-left px-4 py-3 text-zinc-400 font-medium">Tipo</th>
                <th className="text-left px-4 py-3 text-zinc-400 font-medium">Link</th>
                <th className="text-right px-5 py-3 text-zinc-400 font-medium">Valor</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={5} className="text-center py-10 text-zinc-500">Carregando...</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={5} className="text-center py-10 text-zinc-500">Nenhum job neste período</td></tr>
              )}
              {filtered.map(job => (
                <tr key={job.id} className="border-b border-zinc-800/40 hover:bg-zinc-800/20">
                  <td className="px-5 py-3 text-white">{job.name}</td>
                  <td className="px-4 py-3">
                    {job.client && <Badge color={job.client.color}>{job.client.name}</Badge>}
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">
                    {job.type === 'hora' && `${formatarHoras(job.hours)} × R$${job.hourly_rate}/h`}
                    {job.type === 'fechado' && 'Valor fechado'}
                    {job.type === 'pacote' && getPackTag(job)}
                  </td>
                  <td className="px-4 py-3">
                    {job.clickup_url && (
                      <a href={job.clickup_url} target="_blank" rel="noopener noreferrer" className="text-zinc-500 hover:text-red-500">
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-white">
                    {formatCurrency(calculateJobValue(job))}
                  </td>
                </tr>
              ))}
            </tbody>
            {filtered.length > 0 && (
              <tfoot>
                <tr className="border-t border-red-900/30 bg-red-900/5">
                  <td colSpan={4} className="px-5 py-4 text-red-400 font-bold">Total do período</td>
                  <td className="px-5 py-4 text-right text-red-400 font-bold text-lg">
                    {formatCurrency(totalValue)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pix */}
        {settings?.pix_key && filtered.length > 0 && (
          <div className="border-t border-zinc-800 px-6 py-5 flex items-center gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <QrCode size={16} className="text-red-500" />
                <span className="text-white font-semibold text-sm">Pagamento via Pix</span>
              </div>
              <p className="text-zinc-400 text-xs mb-1">Chave CNPJ: <span className="text-white">{settings.pix_key}</span></p>
              {settings.payment_link && (
                <a href={settings.payment_link} target="_blank" rel="noopener noreferrer" className="text-red-500 text-xs hover:underline flex items-center gap-1">
                  <ExternalLink size={10} /> Link de pagamento
                </a>
              )}
            </div>
            {qrDataUrl && (
              <div className="shrink-0">
                <img src={qrDataUrl} alt="QR Code Pix" className="w-24 h-24 rounded-lg bg-white p-1" />
              </div>
            )}
          </div>
        )}

        {!settings?.pix_key && (
          <div className="border-t border-zinc-800 px-6 py-4">
            <p className="text-zinc-500 text-sm">Configure sua chave Pix em <a href="/configuracoes" className="text-red-500 hover:underline">Configurações</a> para exibir QR Code no PDF.</p>
          </div>
        )}
      </div>

      {/* Resumo por cliente */}
      {byClient.length > 1 && (
        <div className="mt-6">
          <h3 className="text-zinc-400 text-sm font-medium mb-3">Resumo por cliente</h3>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {byClient.map(({ client, jobs: cJobs }) => (
              <div key={client.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
                <Badge color={client.color} className="mb-2">{client.name}</Badge>
                <p className="text-white font-bold text-lg mt-1">
                  {formatCurrency(cJobs.reduce((s, j) => s + calculateJobValue(j), 0))}
                </p>
                <p className="text-zinc-500 text-xs">{cJobs.length} job{cJobs.length !== 1 ? 's' : ''}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
