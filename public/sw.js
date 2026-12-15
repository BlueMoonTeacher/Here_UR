// Keep only the public connection screen. App data and sign-in stay on the network.
const prefix = 'here-ur-offline-'
const version = prefix + 'v1'
const offline = '/offline.html'
const mascot = '/gull-leaf-192.png'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(version).then(async (cache) => {
      await cache.addAll([offline, mascot])
      await self.skipWaiting()
    }),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== version)
      await Promise.all(old.map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname === mascot && !url.search) {
    event.respondWith(caches.match(mascot, { cacheName: version }).then((file) => file || fetch(request)))
    return
  }
  // The app uses hash routing. Never intercept /__/auth or other Firebase paths.
  if (request.mode !== 'navigate' || !['/', '/index.html'].includes(url.pathname)) return
  event.respondWith(
    fetch(request).catch(async () => {
      const page = await caches.match(offline, { cacheName: version })
      return (
        page ||
        new Response('인터넷 연결 필요', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      )
    }),
  )
})
