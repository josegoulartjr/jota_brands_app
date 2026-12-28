// A versao vem do ?v= com que a pagina registra este arquivo, e muda a cada
// publicacao. Antes era fixa: o cache de um deploy antigo sobrevivia ao novo,
// o navegador misturava arquivos das duas versoes e a tela abria em branco.
const BUILD_ID = new URL(self.location.href).searchParams.get('v') || 'sem-versao'
const CACHE_VERSION = `jota-brands-${BUILD_ID}`
const STATIC_CACHE = `${CACHE_VERSION}-static`

const STATIC_ASSETS = [
  '/manifest.json',
  '/offline.html',
  '/favicon.ico',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
]

self.addEventListener('install', (event) => {
  // Se um dos arquivos falhar, a instalacao nao pode ser abortada: isso
  // manteria o worker antigo no comando e o usuario preso na versao velha.
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch((erro) => {
        console.warn('[sw] nao foi possivel pre-carregar os arquivos', erro)
      })
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('jota-brands-') && key !== STATIC_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Never cache API routes or Supabase/auth-sensitive requests.
  if (url.pathname.startsWith('/api/')) return

  // Navigation requests: network-first, fall back to offline page.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html'))
    )
    return
  }

  // Static assets (Next build output, icons, etc.): cache-first.
  if (
    url.pathname.startsWith('/_next/static/') ||
    STATIC_ASSETS.includes(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const clone = response.clone()
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone))
            return response
          })
      )
    )
  }
})

self.addEventListener('push', (event) => {
  if (!event.data) return

  let payload
  try {
    payload = event.data.json()
  } catch {
    payload = { title: 'Jota Brands', body: event.data.text() }
  }

  const { title, body, url, tag } = payload

  event.waitUntil(
    self.registration.showNotification(title || 'Jota Brands', {
      body: body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: tag || 'jota-brands',
      data: { url: url || '/' },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || '/'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && 'focus' in client) return client.focus()
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl)
    })
  )
})
