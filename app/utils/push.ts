// Push notifications on this device (installable-app 06, OR-7): what the settings card says, and the key conversions
// the browser's Push API needs. Pure: the browser facts are read by composables/usePush.ts.
import type { PwaWorkerMode } from '#shared/utils/pwa-worker'

/**
 * `not_configured` the installation has no VAPID keys · `worker_off` PWA_WORKER=off · `dev` a development build (no
 * service worker) · `ios_install` an iPhone or iPad in a browser tab (push only exists in the installed app) ·
 * `unsupported` a browser without the Push API · `denied` the person or the browser blocked notifications ·
 * `off` it can be turned on here · `on` this device receives them.
 */
export type PushState = 'not_configured' | 'worker_off' | 'dev' | 'ios_install' | 'unsupported' | 'denied' | 'off' | 'on'
export interface PushFacts {
  /** `GET /push/config` says the installation sends push. */
  configured: boolean
  workerMode: PwaWorkerMode
  dev: boolean
  /** Service workers, the Push API and notifications all exist in this browser. */
  supported: boolean
  /** iOS or iPadOS, not running from the Home Screen. */
  iosTab: boolean
  permission: 'default' | 'granted' | 'denied'
  /** The browser holds a push subscription for this app. */
  subscribed: boolean
}

/** The installation's reasons first (nothing a person can do here), then the device's, then the person's own choice. */
export function pushState(f: PushFacts): PushState {
  if (!f.configured) return 'not_configured'
  if (f.workerMode === 'off') return 'worker_off'
  if (f.dev) return 'dev'
  if (!f.supported) return f.iosTab ? 'ios_install' : 'unsupported'
  if (f.permission === 'denied') return 'denied'
  return f.subscribed && f.permission === 'granted' ? 'on' : 'off'
}

/** The VAPID public key as the server gives it (base64url, no padding) → the bytes `pushManager.subscribe` takes. */
export function base64UrlToBytes(text: string) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}

/** The other way, to compare the key a subscription was made with (`options.applicationServerKey`) with the server's. */
export function bytesToBase64Url(bytes: ArrayBuffer | Uint8Array | null | undefined) {
  if (!bytes) return ''
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return btoa(String.fromCharCode(...view)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
