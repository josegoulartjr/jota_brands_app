'use client'

import { useEffect } from 'react'

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev'

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    // O ?v= carrega a versao desta publicacao para dentro do service worker,
    // que a usa para nomear o cache. Mudando a cada deploy, o navegador
    // instala o worker novo e o cache antigo e apagado automaticamente.
    navigator.serviceWorker.register(`/sw.js?v=${BUILD_ID}`).catch(() => {})
  }, [])

  return null
}
