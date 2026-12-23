// Pages that are there when you press (v0.46.0): pointing at a link (or touching it) asks the server what that page
// asked last time, and any change this person makes retires what was read before it (utils/read-memory.ts).
const INTENT_MS = 60
/** Writes no page shows the result of: marking a notice read. */
const UNSEEN = /\/notifications\/read$/

export default defineNuxtPlugin(() => {
  const router = useRouter()
  let intent: ReturnType<typeof setTimeout> | undefined
  const linked = (ev: Event) => (ev.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="/"]')
  const warm = (link: HTMLAnchorElement) => {
    const to = router.resolve(link.getAttribute('href')!)
    if (to.matched.length && to.path !== router.currentRoute.value.path) warmPage(to)
  }
  document.addEventListener('pointerover', (ev) => {
    clearTimeout(intent)
    const link = ev.pointerType === 'mouse' ? linked(ev) : null
    if (link) intent = setTimeout(warm, INTENT_MS, link)
  }, { passive: true })
  document.addEventListener('pointerdown', (ev) => {
    const link = linked(ev)
    if (link) warm(link)
  }, { passive: true })

  // Every write goes through `fetch`. Counted when it leaves and when it is answered: a read that crossed it on the way
  // may be from before.
  const native = window.fetch
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const method = (args[1]?.method ?? (args[0] instanceof Request ? args[0].method : 'GET')).toUpperCase()
    if (method === 'GET' || method === 'HEAD' || UNSEEN.test(String(args[0] instanceof Request ? args[0].url : args[0]))) return native(...args)
    forgetStaleReads()
    try { return await native(...args) }
    finally { forgetStaleReads() }
  }
})
