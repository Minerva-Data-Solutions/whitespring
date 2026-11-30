// Secrets at rest (calendari-real 04, automatitzacions 06): AES-256-GCM with one 32-byte installation key (base64).
// Calendar credentials read CALENDAR_ENCRYPTION_KEY (then ENCRYPTION_KEY); webhook secrets read ENCRYPTION_KEY (then
// CALENDAR_ENCRYPTION_KEY), so one key is enough for both. The key id (first bytes of its SHA-256) is stored next to
// each value so the key can be rotated. Without a valid key that feature is off; nothing else depends on it. Plain
// secrets never leave this module except towards the provider or the receiver.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { fail } from '../errors'

export type SecretPurpose = 'calendar' | 'webhooks' | 'assistant'
const ERRORS: Record<SecretPurpose, { unavailable: string, unreadable: string }> = {
  calendar: { unavailable: 'calendar_unavailable', unreadable: 'calendar_auth_failed' },
  webhooks: { unavailable: 'webhooks_unavailable', unreadable: 'webhooks_unavailable' },
  // A person's ChatGPT login for Codex (agent-chat): unreadable with another key = connect it again.
  assistant: { unavailable: 'assistant_unavailable', unreadable: 'assistant_codex_reauth' },
}

function key(purpose: SecretPurpose = 'calendar', env: Record<string, string | undefined> = process.env) {
  // An empty value (compose passes unset variables as '') counts as not set.
  const raw = purpose === 'calendar' ? env.CALENDAR_ENCRYPTION_KEY || env.ENCRYPTION_KEY : env.ENCRYPTION_KEY || env.CALENDAR_ENCRYPTION_KEY
  if (!raw) return null
  const k = Buffer.from(raw, 'base64')
  return k.length === 32 ? k : null
}

export const encryptionAvailable = (env?: Record<string, string | undefined>, purpose: SecretPurpose = 'calendar') => key(purpose, env) !== null
const keyIdOf = (k: Buffer) => createHash('sha256').update(k).digest('hex').slice(0, 12)

export function encryptSecret(plain: string, purpose: SecretPurpose = 'calendar') {
  const k = key(purpose)
  if (!k) fail(503, ERRORS[purpose].unavailable)
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', k!, iv)
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  const keyId = keyIdOf(k!)
  return { value: ['v1', keyId, iv.toString('base64url'), ct.toString('base64url'), c.getAuthTag().toString('base64url')].join(':'), keyId }
}

export function decryptSecret(value: string, purpose: SecretPurpose = 'calendar') {
  const k = key(purpose)
  if (!k) fail(503, ERRORS[purpose].unavailable)
  const [v, keyId, iv, ct, tag] = value.split(':')
  // A different key (rotated or lost): the calendar has to be reconnected, a webhook secret rotated; nothing else is lost.
  if (v !== 'v1' || keyId !== keyIdOf(k!) || !iv || !ct || !tag) fail(409, ERRORS[purpose].unreadable)
  const d = createDecipheriv('aes-256-gcm', k!, Buffer.from(iv!, 'base64url'))
  d.setAuthTag(Buffer.from(tag!, 'base64url'))
  return Buffer.concat([d.update(Buffer.from(ct!, 'base64url')), d.final()]).toString('utf8')
}
