// Whitespring service worker (installable-app 02 and 05). Written by hand, served as is at /sw.js (scope: the origin).
//
// It does one thing: when a page load finds no network, it answers with the «Sense connexió» page. Page loads always
// go to the network (a page is rendered per person and per session). It never reads or stores a response: the only
// thing in its cache is /offline, which holds no personal data. `fetch` calls of the app (/api/**), build files
// (/_nuxt/**), fonts and stored files are not intercepted at all — the browser handles them as if there were no worker.
//
// Changing this file: the browser compares it byte by byte on each visit and installs the new one. Bump CACHE when the
// offline page must be fetched again; old `ws-` caches are deleted on activation.

const CACHE = 'ws-offline-v1'
const OFFLINE = '/offline'

self.addEventListener('install', (event) => {
  // `reload`: straight from the server, never a copy from the HTTP cache.
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE, { cache: 'reload' }))))
  // Nothing here belongs to a build, so a new worker can take over at once.
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // The page request leaves at the same time as the worker starts, instead of waiting for it.
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable()
    for (const key of await caches.keys()) if (key.startsWith('ws-') && key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) || await fetch(event.request)
    }
    catch {
      return (await caches.match(OFFLINE)) || Response.error()
    }
  })())
})

// ---- Web Push (installable-app 06, OR-7) ---------------------------------------------------------------------------
// `push`, `notificationclick` and `pushsubscriptionchange` handlers go here. Keep them free of imports: this file is
// not bundled.
