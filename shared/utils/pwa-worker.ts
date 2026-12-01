// Where the service worker is registered (installable-app 05 and 06): `PWA_WORKER` = all | push | off.
//   all   every browser, after the page has loaded (own «Sense connexió» page everywhere)
//   push  only on devices where the person turned push notifications on
//   off   nowhere (and no push)
// The worker costs a start-up on each page load (around 50 ms on a desktop, more on a phone), so `all` waits for a
// measurement on a real phone (docs/verification.md); until then the prudent value is the default.
export const PWA_WORKER_MODES = ['all', 'push', 'off'] as const
export type PwaWorkerMode = typeof PWA_WORKER_MODES[number]
export const PWA_WORKER_DEFAULT: PwaWorkerMode = 'push'

/** The mode from the environment variable; a missing or unknown value is the default. */
export function pwaWorkerMode(value: string | undefined): PwaWorkerMode {
  const v = value?.trim().toLowerCase()
  return (PWA_WORKER_MODES as readonly string[]).includes(v ?? '') ? v as PwaWorkerMode : PWA_WORKER_DEFAULT
}

/**
 * What the app does with the worker when it loads. Never registered in development. In `push` mode loading the app
 * registers nothing — turning push on does — and a worker left without a push subscription is removed.
 */
export function workerAction(mode: PwaWorkerMode, s: { dev: boolean, registered: boolean, subscribed: boolean }): 'register' | 'unregister' | 'none' {
  if (s.dev || mode === 'off') return s.registered ? 'unregister' : 'none'
  if (mode === 'all') return 'register'
  return s.registered && !s.subscribed ? 'unregister' : 'none'
}
