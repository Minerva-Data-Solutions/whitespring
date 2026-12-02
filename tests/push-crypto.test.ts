// installable-app OR-5: Web Push cryptography with node:crypto only (decision 03). The vectors are the ones printed in
// RFC 8291 §5 and Appendix A (message encryption) and RFC 8292 §2.4 (VAPID). No database.
import { createECDH, createPublicKey, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { encryptPush, encryptWith, validSubscriptionKeys } from '../server/services/push/encrypt'
import { generateVapidKeys, vapidAuthorization, vapidConfig, vapidStatus } from '../server/services/push/vapid'

const b64u = (s: string) => Buffer.from(s, 'base64url')

// RFC 8291 §5 / Appendix A.
const RFC8291 = {
  plaintext: 'When I grow up, I want to be a watermelon',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  header: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
}
// RFC 8292 §2.4: a token and the key that signed it.
const RFC8292 = {
  token: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJFUzI1NiJ9.eyJhdWQiOiJodHRwczovL3B1c2guZXhhbXBsZS5uZXQiLCJleHAiOjE0NTM1MjM3NjgsInN1YiI6Im1haWx0bzpwdXNoQGV4YW1wbGUuY29tIn0.i3CYb7t4xfxCDquptFOepC9GAu_HLGkMlMuCGSK2rpiUfnK9ojFwDXb1JrErtmysazNjjvW2L9OkSSHzvoD1oA',
  key: 'BA1Hxzyi1RUM1b5wjxsn7nGxAszw2u61m164i3MrAIxHF6YK5h4SDYic-dRuU_RCPCfA5aq9ojSwk5Y2EmClBPs',
}

/** ES256 over `header.claims` with the raw P-256 public key, as a push service checks it. */
function verifyToken(token: string, publicKey: string) {
  const [h, c, s] = token.split('.')
  const raw = b64u(publicKey)
  const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } })
  return verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, b64u(s!))
}
const parse = (authorization: string) => {
  const m = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(authorization)!
  const [h, c] = m[1]!.split('.')
  return { token: m[1]!, k: m[2]!, header: JSON.parse(b64u(h!).toString()), claims: JSON.parse(b64u(c!).toString()) }
}

describe('OR-5 message encryption (RFC 8291, aes128gcm)', () => {
  it('reproduces the RFC 8291 §5 message byte for byte, with the 86-octet header of Appendix A', () => {
    const sender = createECDH('prime256v1')
    sender.setPrivateKey(b64u(RFC8291.asPrivate))
    expect(sender.getPublicKey().toString('base64url')).toBe(RFC8291.asPublic)
    const body = encryptWith(Buffer.from(RFC8291.plaintext), { p256dh: RFC8291.uaPublic, auth: RFC8291.auth }, b64u(RFC8291.salt), sender)
    expect(body.toString('base64url')).toBe(RFC8291.body)
    expect(body.subarray(0, 86).toString('base64url')).toBe(RFC8291.header)
    expect(body.length).toBe(86 + 41 + 1 + 16) // header, text, delimiter, tag (the example's «Content-Length: 145» is off by one)
  })

  it('uses a fresh salt and a fresh key pair for every message', () => {
    const keys = { p256dh: RFC8291.uaPublic, auth: RFC8291.auth }
    const a = encryptPush('hola', keys)
    const b = encryptPush('hola', keys)
    expect(a.subarray(0, 16).equals(b.subarray(0, 16))).toBe(false) // salt
    expect(a.subarray(21, 86).equals(b.subarray(21, 86))).toBe(false) // sender public key
    expect(a.readUInt32BE(16)).toBe(4096)
    expect(a[20]).toBe(65)
  })

  it('refuses a message that would not fit one 4096-octet record', () => {
    const keys = { p256dh: RFC8291.uaPublic, auth: RFC8291.auth }
    expect(encryptPush('x'.repeat(3993), keys).length).toBe(4096)
    expect(() => encryptPush('x'.repeat(3994), keys)).toThrow('payload_too_large')
  })

  it('accepts only an uncompressed P-256 point and a 16-octet secret as subscription keys', () => {
    expect(validSubscriptionKeys({ p256dh: RFC8291.uaPublic, auth: RFC8291.auth })).toBe(true)
    expect(validSubscriptionKeys({ p256dh: RFC8291.uaPublic, auth: 'c2hvcnQ' })).toBe(false)
    expect(validSubscriptionKeys({ p256dh: RFC8291.uaPublic.slice(0, -4), auth: RFC8291.auth })).toBe(false)
    // 65 octets with the right prefix, but not a point of the curve (RFC 8291 §7 asks for the check).
    const off = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url')
    expect(validSubscriptionKeys({ p256dh: off, auth: RFC8291.auth })).toBe(false)
    expect(validSubscriptionKeys({ p256dh: 'no és base64', auth: RFC8291.auth })).toBe(false)
  })
})

describe('OR-5 VAPID (RFC 8292)', () => {
  it('the checker used below accepts the RFC 8292 §2.4 example and refuses a changed token', () => {
    expect(verifyToken(RFC8292.token, RFC8292.key)).toBe(true)
    expect(verifyToken(RFC8292.token.replace('eyJhdWQi', 'eyJhdWQj'), RFC8292.key)).toBe(false)
  })

  it('signs an ES256 token for the endpoint\'s origin, valid for 12 hours, verifiable with the public key it carries', () => {
    const keys = generateVapidKeys()
    const cfg = vapidConfig({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'mailto:ops@example.test' })!
    const now = Date.UTC(2026, 11, 1, 10)
    const a = parse(vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', cfg, now))
    expect(a.header).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(a.claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: now / 1000 + 12 * 3600, sub: 'mailto:ops@example.test' })
    expect(a.k).toBe(keys.publicKey)
    expect(b64u(a.token.split('.')[2]!).length).toBe(64) // r||s, not DER
    expect(verifyToken(a.token, keys.publicKey)).toBe(true)
    expect(verifyToken(a.token, generateVapidKeys().publicKey)).toBe(false)
  })

  it('reuses the token for an origin until its last hour, and never across origins', () => {
    const keys = generateVapidKeys()
    const cfg = vapidConfig({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, APP_URL: 'https://app.example.test' })!
    const t0 = Date.UTC(2026, 11, 1, 10)
    const first = vapidAuthorization('https://web.push.apple.com/a', cfg, t0)
    expect(vapidAuthorization('https://web.push.apple.com/b', cfg, t0 + 10 * 3600_000)).toBe(first)
    expect(parse(first).claims.sub).toBe('https://app.example.test') // no VAPID_SUBJECT: the installation's address
    const renewed = vapidAuthorization('https://web.push.apple.com/b', cfg, t0 + 11 * 3600_000 + 1000)
    expect(renewed).not.toBe(first)
    expect(parse(vapidAuthorization('https://updates.push.services.mozilla.com/wpush/v2/x', cfg, t0)).claims.aud).toBe('https://updates.push.services.mozilla.com')
  })

  it('every generated pair is usable, also the one in 256 whose scalar starts with a zero octet', () => {
    for (let i = 0; i < 2000; i++) {
      const k = generateVapidKeys()
      if (k.privateKey.length !== 43 || !vapidConfig({ VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey })) throw new Error(`unusable pair at ${i}`)
    }
  })

  it('is off without both keys, and says when the pair is not a valid one', () => {
    const keys = generateVapidKeys()
    expect(vapidConfig({})).toBeNull()
    expect(vapidStatus({})).toBe('not_configured_push')
    expect(vapidConfig({ VAPID_PUBLIC_KEY: keys.publicKey })).toBeNull()
    expect(vapidStatus({ VAPID_PUBLIC_KEY: keys.publicKey })).toBe('invalid_push_keys')
    // A public key that does not belong to the private key would be refused by every push service.
    const other = generateVapidKeys()
    expect(vapidConfig({ VAPID_PUBLIC_KEY: other.publicKey, VAPID_PRIVATE_KEY: keys.privateKey })).toBeNull()
    expect(vapidStatus({ VAPID_PUBLIC_KEY: other.publicKey, VAPID_PRIVATE_KEY: keys.privateKey })).toBe('invalid_push_keys')
    expect(vapidStatus({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey })).toBe('configured_push')
  })
})
