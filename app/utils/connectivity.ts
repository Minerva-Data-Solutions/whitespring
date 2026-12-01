// When the app says «Sense connexió» (installable-app 05). `navigator.onLine` alone is not reliable — it stays true on
// a network without internet — so the server's answer decides: the browser's `offline` event shows it at once, a
// request that failed at the network only counts if the server does not answer either, and it is taken back when
// the server answers again. No browser API in here: the composable wires the events (useConnectivity.ts).

/** How often the server is asked again while there is no connection. */
export const RETRY_MS = 5000

export interface ConnectivityDeps {
  /** True when the server answered (`GET /health`). Must not throw. */
  probe: () => Promise<boolean>
  /** Runs `fn` after `ms`; returns how to cancel it. */
  later: (fn: () => void, ms: number) => () => void
  onLost: () => void
  onRestored: () => void
}

export function createConnectivity(deps: ConnectivityDeps) {
  let offline = false
  let running: Promise<void> | null = null
  let cancel: (() => void) | null = null

  function mark() {
    if (offline) return
    offline = true
    deps.onLost()
  }
  /** One question to the server at a time, whoever asks. */
  function ask(): Promise<void> {
    if (running) return running
    cancel?.()
    cancel = null
    running = deps.probe().catch(() => false).then((ok) => {
      running = null
      if (!ok) {
        mark()
        cancel = deps.later(() => { cancel = null; void ask() }, RETRY_MS)
      }
      else if (offline) {
        offline = false
        deps.onRestored()
      }
    })
    return running
  }

  return {
    get offline() { return offline },
    /** The browser said the network is gone. */
    lost() { mark(); void ask() },
    /** A request failed at the network (not an HTTP error): it may be this one address, so the server is asked first. */
    suspect() { void ask() },
    /** The browser says it is back, the tab is in view again or the person asks: believed only if the server answers. */
    check: () => (offline ? ask() : Promise.resolve()),
    /** The question in flight, if any (tests). */
    settled: () => running ?? Promise.resolve(),
  }
}
