// Starts watching the connection (useConnectivity.ts) and listens for a new build (installable-app OR-3).
export default defineNuxtPlugin((nuxtApp) => {
  const { offline, stale } = useConnectivity()
  startConnectivity({ offline, stale })
  // Another page reads its own data: nothing old is left to point at.
  useRouter().afterEach(() => { stale.value = false })

  // Nuxt asks for the build id now and then; a different one means a deployment happened while this window was open.
  const newVersion = useState('new-version', () => false)
  nuxtApp.hook('app:manifest:update', () => { newVersion.value = true })
})
