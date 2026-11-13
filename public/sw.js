const CACHE = 'hoopdiary-static-v3'
const STATIC = ['/icon-192.png', '/icon-512.png', '/manifest.json']

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(STATIC).catch(() => {}))
  )
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', event => {
  // Let app code, page navigations, and API requests go straight to network.
  if (event.request.mode === 'navigate') return
  if (event.request.method !== 'GET') return
  if (!event.request.url.startsWith(self.location.origin)) return

  const url = new URL(event.request.url)
  if (url.pathname.startsWith('/_next/') || url.pathname.startsWith('/api/')) return
  if (!STATIC.includes(url.pathname)) return

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached
      return fetch(event.request).then(res => res.ok ? res : Promise.reject()).catch(() => cached)
    })
  )
})
