// Web Push message encryption (RFC 8291, content coding `aes128gcm` of RFC 8188) with node:crypto only: the `web-push`
// package is MPL-2.0 (installable-app 03). One record per message; tested against the RFC 8291 §5 vector.
import { createCipheriv, createECDH, hkdfSync, randomBytes, type ECDH } from 'node:crypto'

export interface SubscriptionKeys {
  /** The browser's P-256 public key, uncompressed (65 octets), base64url. */
  p256dh: string
  /** The browser's authentication secret (16 octets), base64url. */
  auth: string
}

const RECORD_SIZE = 4096
/** Largest message that fits one record: 4096 − 86 (header) − 16 (tag) − 1 (delimiter), RFC 8291 §4. */
export const MAX_PLAINTEXT = 3993
const hkdf = (ikm: Buffer, salt: Buffer, info: Buffer, length: number) => Buffer.from(hkdfSync('sha256', ikm, salt, info, length))
/** Strict base64url: anything else decodes to nothing (Node would skip the characters it does not know). */
export const fromBase64Url = (s: string) => (/^[\w-]+$/.test(s) ? Buffer.from(s, 'base64url') : Buffer.alloc(0))

/** The keys a browser sends with its subscription: a point of the curve and a 16-octet secret (RFC 8291 §7). */
export function validSubscriptionKeys(keys: SubscriptionKeys) {
  const point = fromBase64Url(keys.p256dh)
  if (point.length !== 65 || point[0] !== 4 || fromBase64Url(keys.auth).length !== 16) return false
  try {
    const probe = createECDH('prime256v1')
    probe.generateKeys()
    probe.computeSecret(point) // throws when the point is not on the curve
    return true
  }
  catch { return false }
}

/** The encryption itself, with the salt and the sender key pair given: only the tests fix them (RFC vectors). */
export function encryptWith(plaintext: Buffer, keys: SubscriptionKeys, salt: Buffer, sender: ECDH) {
  if (plaintext.length > MAX_PLAINTEXT) throw new Error('payload_too_large')
  const uaPublic = fromBase64Url(keys.p256dh)
  const asPublic = sender.getPublicKey()
  const ikm = hkdf(sender.computeSecret(uaPublic), fromBase64Url(keys.auth), Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32)
  const cek = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
  const nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12)
  const cipher = createCipheriv('aes-128-gcm', cek, nonce)
  // 0x02 = padding delimiter of the last (and only) record.
  const record = Buffer.concat([cipher.update(plaintext), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()])
  const header = Buffer.alloc(21)
  salt.copy(header, 0)
  header.writeUInt32BE(RECORD_SIZE, 16)
  header[20] = asPublic.length
  return Buffer.concat([header, asPublic, record])
}

/** The request body for one push message: a new salt and a new key pair every time, never reused. */
export function encryptPush(plaintext: string | Buffer, keys: SubscriptionKeys) {
  const sender = createECDH('prime256v1')
  sender.generateKeys()
  return encryptWith(Buffer.from(plaintext), keys, randomBytes(16), sender)
}
