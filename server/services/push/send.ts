// One Web Push request (RFC 8030 §5): encrypted body, VAPID header, TTL, and what the answer means. Nothing is sent
// without VAPID keys or to a host outside the closed list. The endpoint, the keys, the token and the text never reach a
// log or an error: callers only get a short code.
import { safeFetch, UnsafeUrlError } from '../net'
import { encryptPush, type SubscriptionKeys } from './encrypt'
import { allowedPushEndpoint } from './hosts'
import { vapidAuthorization, vapidConfig } from './vapid'

export interface PushTarget extends SubscriptionKeys { endpoint: string }
export interface PushMessage {
  /** JSON sent encrypted; see `pushPayload` in outbox.ts for its shape. */
  payload: unknown
  /** How long the push service keeps it for a device that is away. */
  ttlSeconds: number
  /** Opaque (hexadecimal, not encrypted): an undelivered message with the same topic is replaced. */
  topic?: string
}
export type PushOutcome
  = | { result: 'sent' }
    /** 404 or 410: the subscription no longer exists; remove it and never send to it again. */
    | { result: 'gone', code: string }
    /** 429, 5xx, timeout or network error: worth another attempt (after `retryAfter`, if the service gave one). */
    | { result: 'retry', code: string, retryAfter: string | null }
    | { result: 'failed', code: string }

// ---- transport (replaceable in tests)
export interface PushResponse { status: number, retryAfter: string | null }
export type PushTransport = (endpoint: string, init: { headers: Record<string, string>, body: Buffer }) => Promise<PushResponse>
const httpTransport: PushTransport = async (endpoint, init) => {
  // No redirects: one would take the request off the allow-list.
  const res = await safeFetch(endpoint, { method: 'POST', headers: init.headers, body: init.body as never }, { maxRedirects: 0, timeoutMs: 10_000 })
  await res.body?.cancel().catch(() => undefined) // never read or keep what the push service answers
  return { status: res.status, retryAfter: res.headers.get('retry-after') }
}
let transport: PushTransport = httpTransport
export function setPushTransport(t: PushTransport | null) { transport = t ?? httpTransport }

export async function sendPush(target: PushTarget, message: PushMessage): Promise<PushOutcome> {
  const cfg = vapidConfig()
  if (!cfg) return { result: 'failed', code: 'push_not_configured' }
  if (!allowedPushEndpoint(target.endpoint)) return { result: 'failed', code: 'push_endpoint_not_allowed' }
  let body: Buffer
  try { body = encryptPush(JSON.stringify(message.payload), target) }
  catch { return { result: 'failed', code: 'invalid_subscription_keys' } }
  const headers: Record<string, string> = {
    'Authorization': vapidAuthorization(target.endpoint, cfg),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    'TTL': String(Math.max(0, Math.floor(message.ttlSeconds))),
    'Urgency': 'normal',
    ...(message.topic ? { Topic: message.topic } : {}),
  }
  let res: PushResponse
  try { res = await transport(target.endpoint, { headers, body }) }
  catch (err) {
    if (err instanceof UnsafeUrlError) return { result: 'failed', code: err.message === 'too_many_redirects' ? 'redirect' : 'push_endpoint_not_allowed' }
    return { result: 'retry', code: (err as Error)?.name === 'TimeoutError' ? 'timeout' : 'network_error', retryAfter: null }
  }
  if (res.status >= 200 && res.status < 300) return { result: 'sent' }
  const code = `http_${res.status}`
  if (res.status === 404 || res.status === 410) return { result: 'gone', code }
  if (res.status === 408 || res.status === 429 || res.status >= 500) return { result: 'retry', code, retryAfter: res.retryAfter }
  // 400, 401, 403, 413…: the request itself is wrong (403 on every device = the VAPID keys changed); retrying cannot help.
  return { result: 'failed', code }
}
