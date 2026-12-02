// Push notifications in the open app (installable-app OR-7): a tapped notification brings its page, and this device's
// subscription is re-sent each time the app opens with a signed-in person of the team.
export default defineNuxtPlugin(() => {
  if (!('serviceWorker' in navigator)) return
  // public/sw.js asks the open window to go to the notification's page: in-app navigation, so the pages' own
  // «unsaved changes» questions still apply (a reload would skip them). Same origin only.
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data as { type?: string, url?: string } | null
    if (data?.type !== 'ws-navigate' || typeof data.url !== 'string') return
    let to: URL
    try { to = new URL(data.url, location.origin) }
    catch { return }
    if (to.origin === location.origin) void navigateTo(`${to.pathname}${to.search}${to.hash}`)
  })
  const push = usePush()
  const me = useMe()
  onNuxtReady(() => watch(() => me.value?.id, () => void push.keepFresh(), { immediate: true }))
})
