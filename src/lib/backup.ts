/**
 * Cópia de segurança.
 *
 * A lixeira protege contra erro na ferramenta. Ela não protege contra perder o
 * Supabase: se o projeto sumir, a lixeira some junto. A única proteção real é
 * uma cópia FORA do Supabase, na mão do dono.
 *
 * Duas coisas moram aqui:
 *   montarRetrato  -> o conteúdo de tudo, pronto para gravar ou baixar
 *   nomeDoArquivo  -> o nome do arquivo que o usuário baixa
 */

export interface Retrato {
  gerado_em: string
  total_jobs: number
  total_clientes: number
  total_lancamentos: number
  conteudo: {
    clients: unknown[]
    jobs: unknown[]
    pack_items: unknown[]
    transactions: unknown[]
    invoices: unknown[]
    job_comments: unknown[]
  }
}

export interface TabelasDoRetrato {
  clients: unknown[]
  jobs: unknown[]
  pack_items: unknown[]
  transactions: unknown[]
  invoices: unknown[]
  job_comments: unknown[]
}

/** Monta o retrato a partir das tabelas já lidas. */
export function montarRetrato(tabelas: TabelasDoRetrato, agora: Date): Retrato {
  return {
    gerado_em: agora.toISOString(),
    total_jobs: tabelas.jobs.length,
    total_clientes: tabelas.clients.length,
    total_lancamentos: tabelas.transactions.length,
    conteudo: tabelas,
  }
}

/** jota-brands-backup-2026-12-28.json */
export function nomeDoArquivo(agora: Date): string {
  const d = String(agora.getDate()).padStart(2, '0')
  const m = String(agora.getMonth() + 1).padStart(2, '0')
  return `jota-brands-backup-${agora.getFullYear()}-${m}-${d}.json`
}

/** O resumo que a tela mostra depois de baixar. */
export function resumirRetrato(r: Retrato): string {
  return `${r.total_jobs} jobs, ${r.total_clientes} clientes e ${r.total_lancamentos} lançamentos`
}
