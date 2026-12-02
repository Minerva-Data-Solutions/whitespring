// Push notifications on this device (installable-app 06, OR-7). A device is this browser or installed app: turning
// push on registers the service worker, asks the browser's permission, subscribes with the installation's public key
// and tells the server (which ties the device to this session). Team only: client users never reach this.
// The subscription's endpoint and keys go to the server and nowhere else (never a log).
import { base64UrlToBytes, bytesToBase64Url, pushState, type PushState } from '~/utils/push'

export interface PushConfig { enabled: boolean, publicKey: string | null }
export interface PushDevice { id: string, label: string | null, createdAt: string, lastSuccessAt: string | null, current: boolean }
interface BrowserFacts { supported: boolean, iosTab: boolean, permission: NotificationPermission, subscribed: boolean }
/** What happened when the person asked to turn push on here. */
export type EnableResult = 'on' | 'denied' | 'dismissed' | 'unavailable'

const DEVICES = '/api/v1/me/push-subscriptions'
// Who turned push on in this browser. A subscription outlives a session; if someone else signs in here it is removed
// instead of being handed to them.
const OWNER = 'ws-push-user'
const owner = {
  get: () => { try { return localStorage.getItem(OWNER) } catch { return null } },
  set: (id: string | null) => { try { if (id) localStorage.setItem(OWNER, id); else localStorage.removeItem(OWNER) } catch { /* private mode: nothing to remember */ } },
}

export function usePush() {
  const worker = usePwaWorker()
  const me = useMe()
  const api = useApi()
  const config = useState<PushConfig | null>('push-config', () => null)
  // Read in the browser only (`inspect`); null until then, so nothing is claimed about a device not looked at yet.
  const facts = useState<BrowserFacts | null>('push-facts', () => null)
  /** Set when opening the app found that the server no longer knows this device: said once, by the layout. */
  const stopped = useState('push-stopped', () => false)

  const supported = () => import.meta.client && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  /** This browser's push subscription, if it has one. */
  const subscription = async () => (supported() ? (await worker.registration())?.pushManager.getSubscription() ?? null : null)

  /** What the settings card says about this device; null while the installation or the browser is not known yet. */
  const state = computed<PushState | null>(() => (config.value && facts.value
    ? pushState({ configured: config.value.enabled, workerMode: worker.mode.value, dev: import.meta.dev, ...facts.value })
    : null))

  /** Look at this browser again (permission and subscription change outside the app). */
  async function inspect() {
    const ok = supported()
    const sub = ok ? await subscription().catch(() => null) : null
    facts.value = {
      supported: ok,
      iosTab: isAppleTouchDevice() && !runsInstalled(),
      permission: ok ? Notification.permission : 'default',
      // A subscription left by someone else on this browser is not this person's «on».
      subscribed: !!sub && owner.get() === me.value?.id,
    }
  }
  /** Whether the installation sends push, and its public key (also read while the page is rendered on the server). */
  async function loadConfig() {
    config.value = await api<PushConfig>('/api/v1/push/config')
    return config.value
  }

  const subscribe = (reg: ServiceWorkerRegistration, publicKey: string) =>
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) })
  /**
   * Register this browser's subscription with the server (the person turned push on), or — `refresh` — only bring a
   * device the server still knows up to date (the app opened).
   */
  function post(sub: PushSubscription, refresh = false) {
    const { endpoint, keys } = sub.toJSON()
    return $fetch<PushDevice>(DEVICES as string, { method: 'POST', body: { endpoint, keys, ...(refresh ? { refresh: true } : {}) } })
  }
  /** Remove the browser's subscription; in `push` mode the worker goes with it. */
  async function drop(sub: PushSubscription | null) {
    await sub?.unsubscribe().catch(() => false)
    owner.set(null)
    await worker.sync().catch(() => undefined)
  }

  /**
   * Turn push on for this device. Must start from a click: the browser's permission question comes first, while the
   * click still counts as the person's gesture. Throws what the server refused (a coded error to show).
   */
  async function enable(): Promise<EnableResult> {
    const key = config.value?.publicKey
    if (!supported() || !config.value?.enabled || !key || !me.value) return 'unavailable'
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') { await inspect(); return permission === 'denied' ? 'denied' : 'dismissed' }
    const reg = await worker.register()
    if (!reg) return 'unavailable'
    let sub: PushSubscription | null = null
    try {
      sub = await reg.pushManager.getSubscription()
      // A subscription made with another key (the installation's keys changed) cannot be delivered to: start again.
      if (sub && bytesToBase64Url(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null }
      sub ??= await subscribe(reg, key)
      await post(sub)
      owner.set(me.value.id)
    }
    catch (e) {
      await drop(sub)
      await inspect()
      throw e
    }
    await inspect()
    return 'on'
  }

  /** Turn push off for this device: the browser forgets the subscription and the server forgets the device. */
  async function disable(deviceId?: string | null) {
    await drop(await subscription().catch(() => null))
    await inspect()
    if (deviceId) await $fetch<unknown>(`${DEVICES}/${deviceId}` as string, { method: 'DELETE' })
  }

  /** Signing out: this browser stops receiving (the server's device goes with the session). Never throws. */
  async function forget() {
    try { await drop(await subscription()) }
    catch { /* signing out must not fail over this */ }
    facts.value = null
  }

  /**
   * When the app opens: re-send this device's subscription so it stays fresh (iOS drops stale ones). Only a refresh:
   * the device in the person's list is their consent, so when the server no longer knows this one (removed from
   * another browser, or gone with a session that ended) this browser stops being a device and says so once (`stopped`);
   * the person turns push on again with a click. A subscription that belongs to another person of this browser is
   * removed too; one the browser has lost is left alone (the card then offers to turn push on again).
   */
  async function keepFresh() {
    const user = me.value
    if (!user || !supported()) return
    let sub: PushSubscription | null = null
    try {
      sub = await subscription()
      if (!sub) return
      // Someone else's (a shared browser), or a client user (no push in the portal): this browser stops receiving.
      if (user.role === 'client' || owner.get() !== user.id) return void await drop(sub)
      const cfg = await loadConfig()
      if (!cfg.enabled || !cfg.publicKey) return
      if (bytesToBase64Url(sub.options.applicationServerKey) === cfg.publicKey) return void await post(sub, true)
      // The installation's keys changed: subscribe again with the new one (permission is already granted).
      await sub.unsubscribe()
      // `register()`, not the existing registration: in `push` mode the load-time check may have just removed a worker
      // it saw without a subscription.
      const reg = await worker.register()
      sub = reg && Notification.permission === 'granted' ? await subscribe(reg, cfg.publicKey) : null
      if (sub) await post(sub, true)
    }
    catch (e) {
      if (errorCode(e) !== 'push_device_unknown') return console.error('[push] could not refresh this device', errorCode(e))
      await drop(sub)
      if (facts.value) await inspect()
      stopped.value = true
    }
  }

  return { config, state, stopped, inspect, loadConfig, enable, disable, forget, keepFresh, devicesUrl: DEVICES }
}
