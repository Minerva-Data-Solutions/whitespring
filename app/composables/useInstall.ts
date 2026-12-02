// Installing the app from the browser (installable-app OR-1). Chrome and Edge hand over an event that opens their
// install dialog; iOS, iPadOS and Safari on a Mac only install by hand, so the app explains the steps instead.
// Nothing is shown unasked: the browser's own banner is held back and the person opens «Instal·la l'app» themself.
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
/** `prompt`: the browser installs on a click · `ios` / `safari`: written steps · `browser`: where to look in the menu. */
export type InstallHow = 'prompt' | 'ios' | 'safari' | 'browser'

// Browser-only state (never written on the server): the event can be used once and is not serialisable.
const offer = shallowRef<InstallPromptEvent | null>(null)
const installed = ref(false)

/** Called once when the app starts in the browser (plugins/install.client.ts): the event fires early. */
export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    offer.value = e as InstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    offer.value = null
    installed.value = true
  })
}

/** iPhone, iPad or iPod. iPadOS says it is a Mac; a Mac has no touch points. Browser only. */
export function isAppleTouchDevice() {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}
/** The app runs from its own icon (Home Screen, Dock, installed window), not in a browser tab. Browser only. */
export function runsInstalled() {
  return window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches
    || (navigator as { standalone?: boolean }).standalone === true
}

function platform(): Exclude<InstallHow, 'prompt'> {
  const ua = navigator.userAgent
  if (isAppleTouchDevice()) return 'ios'
  if (ua.includes('Macintosh') && ua.includes('Safari') && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua)) return 'safari'
  return 'browser'
}

export function useInstall() {
  /** Read it in the browser only (it looks at the device). */
  const how = computed<InstallHow>(() => (offer.value ? 'prompt' : platform()))
  /** Opens the browser's install dialog. True when the person accepted. */
  async function install() {
    const e = offer.value
    if (!e) return false
    offer.value = null // the event only works once; the browser sends another if the person dismisses
    await e.prompt()
    return (await e.userChoice).outcome === 'accepted'
  }
  return { how, install, installed: readonly(installed) }
}
