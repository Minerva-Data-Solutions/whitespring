// Whitespring service worker (installable-app 02 and 05). Written by hand, served as is at /sw.js (scope: the origin).
//
// Two jobs: push notifications (the block at the end), and answering a page load that finds no network with the
// «Sense connexió» page. Page loads always go to the network (a page is rendered per person and per session). It
// never reads or stores a response: the only thing in its cache is /offline, which holds no personal data. `fetch`
// calls of the app (/api/**), build files (/_nuxt/**), fonts and stored files are not intercepted at all — the browser
// handles them as if there were no worker.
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
// The server sends the declarative JSON of server/services/push/outbox.ts (`pushPayload`):
//   { "web_push": 8030, "notification": { "title", "navigate", "tag", "lang", "app_badge" }, "app_badge" }
// Safari shows it without running this file; every other browser runs the handler below. Free of imports: this file
// is not bundled.

/** An address of this installation, or the app's start when the message carries anything else. */
function ownAddress(url) {
  if (typeof url === 'string' && url) {
    try {
      const to = new URL(url, self.location.origin)
      if (to.origin === self.location.origin) return to.href
    }
    catch { /* not an address */ }
  }
  return new URL('/', self.location.origin).href
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let notice = {}
    let badge
    try {
      const message = event.data ? event.data.json() : {}
      if (message && typeof message.notification === 'object' && message.notification) notice = message.notification
      badge = notice.app_badge ?? message.app_badge
    }
    catch { /* not our JSON: still shown, below */ }
    const unread = Number(badge)
    if (badge != null && Number.isInteger(unread) && unread >= 0 && self.navigator.setAppBadge) {
      await (unread ? self.navigator.setAppBadge(unread) : self.navigator.clearAppBadge()).catch(() => {})
    }
    // Always shown, whatever arrived: a push that shows nothing makes the browser revoke the subscription.
    const title = typeof notice.title === 'string' && notice.title ? notice.title : self.location.host
    await self.registration.showNotification(title, {
      tag: typeof notice.tag === 'string' ? notice.tag : undefined,
      lang: typeof notice.lang === 'string' ? notice.lang : undefined,
      data: { navigate: ownAddress(notice.navigate) },
    })
  })())
})

// A tapped notification: the app's open window comes forward and goes to the page (in-app navigation, asked through a
// message so nothing typed is lost to a reload; app/plugins/push.client.ts answers it); without a window, one opens.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = ownAddress(event.notification.data && event.notification.data.navigate)
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find(w => w.focused) || windows.find(w => w.visibilityState === 'visible') || windows[0]
    if (!open) return void await self.clients.openWindow(url)
    open.postMessage({ type: 'ws-navigate', url })
    await open.focus().catch(() => {})
  })())
})

// The browser replaced this device's subscription: tell the server with the person's session (best effort; the app
// re-sends it anyway the next time it opens). A refresh, like the app's own: the server only accepts the new endpoint
// for the device this session already has, so a device the person removed from their list does not come back.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const options = event.oldSubscription && event.oldSubscription.options
      const fresh = event.newSubscription || (options ? await self.registration.pushManager.subscribe(options) : null)
      if (!fresh) return
      const { endpoint, keys } = fresh.toJSON()
      await fetch('/api/v1/me/push-subscriptions', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint, keys, refresh: true }) })
    }
    catch { /* nothing to do from here */ }
  })())
})
