// The service worker of the installed app (installable-app 02, 05, 06): /sw.js, scope the whole origin. Where it is
// registered is the installation's choice (`PWA_WORKER`, see shared/utils/pwa-worker.ts); app.vue puts the mode here
// from `settings/public`, so no extra request is made.
import type { PwaWorkerMode } from '#shared/utils/pwa-worker'

const SCRIPT = '/sw.js'

export function usePwaWorker() {
  const mode = useState<PwaWorkerMode>('pwa-worker', () => 'off')
  const supported = import.meta.client && 'serviceWorker' in navigator
  /** Whether a worker may run here at all: a browser that has them, a production build, and not `off`. */
  const available = computed(() => supported && !import.meta.dev && mode.value !== 'off')

  /** This browser's registration, if it has one. */
  const registration = async () => (supported ? await navigator.serviceWorker.getRegistration('/') : undefined)
  /**
   * Registers the worker (safe to repeat) and resolves once it is active; null where there is none to register.
   * Turning push on calls this before subscribing: in `push` mode it is the only thing that registers the worker.
   */
  async function register() {
    if (!available.value) return null
    await navigator.serviceWorker.register(SCRIPT, { scope: '/' })
    return navigator.serviceWorker.ready
  }
  /** Removes the worker and its cache (the «Sense connexió» page). */
  async function unregister() {
    const reg = await registration()
    if (!reg) return false
    for (const key of await caches.keys()) if (key.startsWith('ws-')) await caches.delete(key)
    return reg.unregister()
  }
  /** On load: bring this browser in line with the installation's mode. */
  async function sync() {
    if (!supported) return
    const reg = await registration()
    const subscribed = !!(await reg?.pushManager?.getSubscription().catch(() => null))
    const action = workerAction(mode.value, { dev: import.meta.dev, registered: !!reg, subscribed })
    if (action === 'register') await register()
    else if (action === 'unregister') await unregister()
  }
  return { mode, supported, available, registration, register, unregister, sync }
}
