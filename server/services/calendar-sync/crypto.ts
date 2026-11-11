// Credentials at rest (calendari-real 04): AES-256-GCM with a 32-byte key from CALENDAR_ENCRYPTION_KEY (base64).
// The key id (first bytes of its SHA-256) is stored next to each value so the key can be rotated. Without a valid key
// the calendar integration is off; nothing else in the app depends on it. Plain secrets never leave this module except
// towards the provider.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { fail } from '../errors'

function key(env: Record<string, string | undefined> = process.env) {
  const raw = env.CALENDAR_ENCRYPTION_KEY
  if (!raw) return null
  const k = Buffer.from(raw, 'base64')
  return k.length === 32 ? k : null
}

export const encryptionAvailable = (env?: Record<string, string | undefined>) => key(env) !== null
const keyIdOf = (k: Buffer) => createHash('sha256').update(k).digest('hex').slice(0, 12)

export function encryptSecret(plain: string) {
  const k = key()
  if (!k) fail(503, 'calendar_unavailable')
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', k!, iv)
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  const keyId = keyIdOf(k!)
  return { value: ['v1', keyId, iv.toString('base64url'), ct.toString('base64url'), c.getAuthTag().toString('base64url')].join(':'), keyId }
}

export function decryptSecret(value: string) {
  const k = key()
  if (!k) fail(503, 'calendar_unavailable')
  const [v, keyId, iv, ct, tag] = value.split(':')
  // A different key (rotated or lost): the person has to reconnect; nothing else is lost.
  if (v !== 'v1' || keyId !== keyIdOf(k!) || !iv || !ct || !tag) fail(409, 'calendar_auth_failed')
  const d = createDecipheriv('aes-256-gcm', k!, Buffer.from(iv!, 'base64url'))
  d.setAuthTag(Buffer.from(tag!, 'base64url'))
  return Buffer.concat([d.update(Buffer.from(ct!, 'base64url')), d.final()]).toString('utf8')
}
