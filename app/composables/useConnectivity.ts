// «Sense connexió» with the app open (installable-app 05, OR-3). The app only says it: nothing is kept on the device
// and no button is disabled. When the server answers again the page's data is read again by itself — unless a dialog
// is open or a form has unsaved edits, in which case the person is told and decides (`stale`).
import { createConnectivity } from '~/utils/connectivity'

type Machine = ReturnType<typeof createConnectivity>
let machine: Machine | null = null
// State the page reload does not reach (the timer, the menu's counts): read again when the connection is back.
const listeners = new Set<() => unknown>()

/** Nothing may be thrown away: an open dialog holds what was typed in it, and a registered form may be half written. */
const busy = () => hasUnsavedEdits() || !!document.querySelector('dialog[open]')

export function useConnectivity() {
  const offline = useState('connection-offline', () => false)
  /** The connection came back while something was being written: the page still shows what it had. */
  const stale = useState('connection-stale', () => false)
  /** Ask the server now instead of waiting for the next automatic try. */
  const check = () => machine?.check() ?? Promise.resolve()
  return { offline, stale, check }
}

/** While the component is on screen, run `fn` each time the connection comes back. */
export function onReconnect(fn: () => unknown) {
  onMounted(() => listeners.add(fn))
  onBeforeUnmount(() => listeners.delete(fn))
}

/** Browser only, once (plugins/connectivity.client.ts): wires the browser's events and failed requests to the state. */
export function startConnectivity(state: { offline: Ref<boolean>, stale: Ref<boolean> }) {
  if (machine) return machine
  const native = window.fetch.bind(window)
  machine = createConnectivity({
    // The native fetch, not `$fetch`: an HTTP error is still an answer, and this request must not report itself.
    probe: () => native('/health', { cache: 'no-store' }).then(() => true, () => false),
    later: (fn, ms) => { const id = setTimeout(fn, ms); return () => clearTimeout(id) },
    onLost: () => { state.offline.value = true; state.stale.value = false },
    onRestored: () => {
      state.offline.value = false
      for (const fn of listeners) void fn()
      if (busy()) state.stale.value = true
      else void refreshNuxtData()
    },
  })
  const m = machine
  // Every request of the app goes through `fetch` (`$fetch` and `useFetch` included). One that fails at the network —
  // not an HTTP error, not a request the app cancelled — may mean there is no connection: the server is asked.
  // Leaving the page cancels what was in flight: that is not a lost connection (and the page may come back as it was).
  let leaving = false
  window.addEventListener('pagehide', () => { leaving = true })
  window.addEventListener('pageshow', () => { leaving = false })
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    try { return await native(...args) }
    catch (e) {
      if (!leaving && (e as { name?: string } | null)?.name !== 'AbortError' && sameOrigin(args[0])) m.suspect()
      throw e
    }
  }
  window.addEventListener('offline', () => m.lost())
  window.addEventListener('online', () => void m.check())
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void m.check() })
  if (!navigator.onLine) m.lost()
  return m
}

function sameOrigin(input: Parameters<typeof fetch>[0]) {
  try { return new URL(input instanceof Request ? input.url : String(input), location.href).origin === location.origin }
  catch { return false }
}
