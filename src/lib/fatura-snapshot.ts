/**
 * A fatura como documento.
 *
 * Antes, a página da fatura montava a lista lendo os jobs na hora de abrir.
 * Isso quer dizer que a fatura não guardava nada: se um job sumisse do banco,
 * a fatura que o cliente recebeu passava a mostrar outra coisa — ou nada.
 * Foi assim que a fatura de outubro/2026 virou uma página vazia.
 *
 * Agora a fatura guarda o próprio conteúdo no momento em que é gerada. Depois
 * disso ela não muda mais, aconteça o que acontecer com os jobs.
 */
import { calculateJobValue } from './utils'
import { ordenarComAlteracoes } from './alteracoes'

export interface JobDaFatura {
  id: string
  name: string
  type: string
  hours?: number
  hourly_rate?: number
  fixed_value?: number
  pack_delivered?: number
  pack_total?: number
  clickup_url?: string | null
  parent_job_id?: string | null
  client?: { name?: string; color?: string } | null
  pack_items?: { title?: string | null; url: string }[]
}

export interface LinhaDaFatura {
  job_id: string
  name: string
  client_name?: string
  client_color?: string
  type: string
  value: number
  /** Como o valor foi calculado, para a fatura poder explicá-lo sem ler o job. */
  hours?: number
  hourly_rate?: number
  fixed_value?: number
  pack_delivered?: number
  pack_total?: number
  clickup_url?: string | null
  pack_items: { title?: string | null; url: string }[]
}

export interface SnapshotDaFatura {
  linhas: LinhaDaFatura[]
  total: number
  gerado_em: string
}

/**
 * Congela o conteúdo da fatura: uma linha por job, com o valor daquele momento.
 *
 * Job a R$ 0,00 fica de fora. Zero não é cobrança — ou o valor ainda não foi
 * definido, ou o pacote não fechou — e uma fatura com linhas zeradas é
 * constrangedora na frente do cliente.
 */
export function montarSnapshotDaFatura(jobs: JobDaFatura[], agora: Date): SnapshotDaFatura {
  const linhas: LinhaDaFatura[] = ordenarComAlteracoes(jobs).map((j) => ({
    job_id: j.id,
    name: j.name,
    client_name: j.client?.name,
    client_color: j.client?.color,
    type: j.type,
    value: calculateJobValue(j as Parameters<typeof calculateJobValue>[0]),
    hours: j.hours,
    hourly_rate: j.hourly_rate,
    fixed_value: j.fixed_value,
    pack_delivered: j.pack_delivered,
    pack_total: j.pack_total,
    clickup_url: j.clickup_url ?? null,
    pack_items: (j.pack_items || []).map((i) => ({ title: i.title ?? null, url: i.url })),
  })).filter((l) => l.value > 0)

  return {
    linhas,
    total: linhas.reduce((soma, l) => soma + l.value, 0),
    gerado_em: agora.toISOString(),
  }
}

/**
 * Dois retratos são o mesmo documento? Compara o conteúdo, não a hora em que
 * foi gerado — senão gerar a fatura duas vezes seguidas criaria duas versões
 * idênticas e encheria o Histórico à toa.
 */
export function snapshotsIguais(a: SnapshotDaFatura | null, b: SnapshotDaFatura): boolean {
  if (!a) return false
  if (a.total !== b.total) return false
  if (a.linhas.length !== b.linhas.length) return false
  return JSON.stringify(a.linhas) === JSON.stringify(b.linhas)
}
