/* Tranziran Frota: somente shell/assets. Dados operacionais ficam no IndexedDB. */
const VERSION = 'trz-frota-shell-v1'
const STATIC_CACHE = `${VERSION}-static`
const PAGE_CACHE = `${VERSION}-pages`
const OFFLINE_ROUTE = '/offline'
const PUBLIC_SHELL = [
  OFFLINE_ROUTE,
  '/manifest.webmanifest',
  '/icon',
  '/apple-icon',
  '/favicon.ico',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE).then(async (cache) => {
      for (const path of PUBLIC_SHELL) {
        try {
          await cache.add(new Request(path, { cache: 'reload' }))
        } catch {
          // Um asset opcional não deve impedir a instalação do shell restante.
        }
      }
    })
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) =>
                  key.startsWith('trz-frota-shell-') &&
                  key !== STATIC_CACHE &&
                  key !== PAGE_CACHE
              )
              .map((key) => caches.delete(key))
          )
        ),
      self.clients.claim(),
    ])
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

function isStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/_next/static/') ||
      url.pathname.startsWith('/branding/') ||
      url.pathname.startsWith('/models/') ||
      url.pathname === '/icon' ||
      url.pathname === '/apple-icon' ||
      url.pathname === '/favicon.ico' ||
      url.pathname === '/manifest.webmanifest')
  )
}

self.addEventListener('fetch', (event) => {
  const request = event.request

  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Nunca intercepta Supabase, Auth, API ou Server Actions.
  if (url.origin !== self.location.origin) return
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    request.headers.get('next-action')
  ) {
    return
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        const network = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone())
            return response
          })
          .catch(() => cached)

        return cached || network
      })
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGE_CACHE)

        try {
          const response = await fetch(request)

          if (response.ok && url.pathname === OFFLINE_ROUTE) {
            await cache.put(OFFLINE_ROUTE, response.clone())
          }

          return response
        } catch {
          return (
            (await cache.match(request)) ||
            (await cache.match(OFFLINE_ROUTE)) ||
            Response.error()
          )
        }
      })()
    )
  }
})
