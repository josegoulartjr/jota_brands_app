/**
 * Quem passa pelo porteiro sem estar logado.
 *
 * Em 28/12/2026 o retrato diário foi publicado e parecia funcionar: aberto no
 * navegador respondia `ok`. Só que ali havia um usuário logado. O cron da
 * Vercel não tem login, e o porteiro o mandava para a tela de login — o
 * backup nunca teria rodado, em silêncio, todos os dias.
 *
 * Por isso a regra mora aqui, com teste: toda rota nova que precise rodar sem
 * login tem que entrar nesta lista de propósito, e quem esquecer vê o teste
 * falhar em vez de descobrir meses depois.
 *
 * Nenhuma rota desta lista mostra dado do dono sem se proteger sozinha:
 *   /api/backup     exige CRON_SECRET e devolve só contagens
 *   /api/keep-alive só conta linhas, não devolve conteúdo
 *   /fatura/...     é o link que o cliente recebe, com token
 */

/** Endereços exatos que dispensam login. */
const EXATOS = new Set([
  '/login',
  '/manifest.json',
  '/sw.js',
  '/offline.html',
  // Chamadas automáticas da Vercel: rodam sem ninguém logado.
  '/api/keep-alive',
  '/api/backup',
])

/** Começos de endereço que dispensam login. */
const COMECOS = ['/fatura/']

export function podePassarSemLogin(pathname: string): boolean {
  if (EXATOS.has(pathname)) return true
  return COMECOS.some(inicio => pathname.startsWith(inicio))
}
