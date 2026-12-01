// VAPID (RFC 8292): the installation identifies itself to the push services with its own key pair. No account with
// anyone. Keys come from the environment (`whitespring-vapid` prints a pair); without them push is off.
import { createECDH, createPrivateKey, sign } from 'node:crypto'

export interface VapidConfig {
  publicKey: string
  privateKey: string
  /** `sub` of the token: a contact for the push service operator (`mailto:` or the https address of the installation). */
  subject: string
}
type Env = Record<string, string | undefined>
export type PushStatus = 'configured_push' | 'not_configured_push' | 'invalid_push_keys'

const b64u = (s: string) => (/^[\w-]+$/.test(s) ? Buffer.from(s, 'base64url') : Buffer.alloc(0))

/** A P-256 pair as base64url: the uncompressed public point (what browsers take as `applicationServerKey`) and the scalar. */
export function generateVapidKeys() {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  // Node drops the scalar's leading zero octets (one pair in 256): a JWK `d` is always 32.
  const d = ecdh.getPrivateKey()
  return { publicKey: ecdh.getPublicKey().toString('base64url'), privateKey: Buffer.concat([Buffer.alloc(32 - d.length), d]).toString('base64url') }
}

function matches(publicKey: string, privateKey: string) {
  const d = b64u(privateKey)
  if (d.length !== 32 || b64u(publicKey).length !== 65) return false
  try {
    const ecdh = createECDH('prime256v1')
    ecdh.setPrivateKey(d)
    return ecdh.getPublicKey().toString('base64url') === publicKey
  }
  catch { return false }
}

/** The key pair in use, or null: push is off (nothing is queued, nothing leaves the server). */
export function vapidConfig(env: Env = process.env): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim()
  const privateKey = env.VAPID_PRIVATE_KEY?.trim()
  if (!publicKey || !privateKey || !matches(publicKey, privateKey)) return null
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT?.trim() || (env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '') }
}

/** For the Integrations page: a half-set or mismatched pair is said, not silently treated as «off». */
export function vapidStatus(env: Env = process.env): PushStatus {
  if (!env.VAPID_PUBLIC_KEY?.trim() && !env.VAPID_PRIVATE_KEY?.trim()) return 'not_configured_push'
  return vapidConfig(env) ? 'configured_push' : 'invalid_push_keys'
}

/** What a browser needs to subscribe. The public key is not a secret. */
export function publicPushConfig() {
  const cfg = vapidConfig()
  return { enabled: !!cfg, publicKey: cfg?.publicKey ?? null }
}

const TOKEN_HOURS = 12
// One token per push service origin, reused until its last hour (Apple asks not to renew more than once an hour).
const tokens = new Map<string, { authorization: string, issuedAt: number, exp: number }>()

/** `Authorization` header for a request to this endpoint's push service. */
export function vapidAuthorization(endpoint: string, cfg: VapidConfig, now = Date.now()) {
  const aud = new URL(endpoint).origin
  const cacheKey = `${cfg.publicKey} ${cfg.subject} ${aud}`
  const cached = tokens.get(cacheKey)
  if (cached && now >= cached.issuedAt && cached.exp - now > 3600_000) return cached.authorization
  const exp = Math.floor(now / 1000) + TOKEN_HOURS * 3600
  const point = b64u(cfg.publicKey)
  const key = createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', d: cfg.privateKey, x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') },
  })
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud, exp, sub: cfg.subject })}`
  // JWS wants r||s (64 octets), not DER.
  const signature = sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')
  const authorization = `vapid t=${unsigned}.${signature}, k=${cfg.publicKey}`
  tokens.set(cacheKey, { authorization, issuedAt: now, exp: exp * 1000 })
  return authorization
}
