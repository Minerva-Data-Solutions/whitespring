// Registers (or removes) the service worker according to `PWA_WORKER`, once the app has loaded and the browser is
// idle, so it never competes with the first render (installable-app OR-4). Never registers in development.
export default defineNuxtPlugin(() => {
  const worker = usePwaWorker()
  if (!worker.supported) return
  onNuxtReady(() => {
    worker.sync().catch(e => console.error('[sw] could not bring the service worker in line', (e as Error | null)?.name ?? 'error'))
  })
})
