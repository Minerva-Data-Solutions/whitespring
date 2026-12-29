// The encryption of private notes (well-done 01, v0.49.0), all in the browser with Web Crypto. One random key encrypts
// the notes; that key is itself kept locked twice, with the password and with a recovery code, so changing the password
// never means encrypting the notes again. Pure: no storage, no requests.
import { KEY_ITERATIONS, type LockedKey } from '#shared/utils/well-done'

/** What can open the notes' key. Each way locks it apart, so one copy cannot stand in for the other. */
export type Way = 'password' | 'recovery'

const IV_BYTES = 12
const encode = (text: string) => new TextEncoder().encode(text)
const random = (bytes: number) => crypto.getRandomValues(new Uint8Array(bytes))
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string) => Uint8Array.from(atob(text), char => char.charCodeAt(0))

/** `context` is not secret but is authenticated: a text moved to another note or person no longer opens. */
async function seal(key: CryptoKey, plain: BufferSource, context: string) {
  const iv = random(IV_BYTES)
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encode(context) }, key, plain))
  return toBase64(new Uint8Array([...iv, ...sealed]))
}
/** Null when the key is not the one that sealed it, or something was changed. */
async function unseal(key: CryptoKey, sealed: string, context: string) {
  try {
    const bytes = fromBase64(sealed)
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, IV_BYTES), additionalData: encode(context) }, key, bytes.subarray(IV_BYTES))
  }
  catch { return null }
}

const importKey = (raw: BufferSource, extractable: boolean) => crypto.subtle.importKey('raw', raw, 'AES-GCM', extractable, ['encrypt', 'decrypt'])

async function keyFrom(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  // The same password typed on two systems may be composed differently.
  const typed = await crypto.subtle.importKey('raw', encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, typed, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
const lockContext = (userId: string, way: Way) => `whitespring:private-key:${way}:${userId}`

/** A new key for someone's notes. It can be exported only so that it can be locked; what stays in the browser cannot. */
export const createNotesKey = () => importKey(random(32), true)

export async function lockKey(key: CryptoKey, secret: string, userId: string, way: Way): Promise<LockedKey> {
  const salt = random(16)
  const locked = await seal(await keyFrom(secret, salt, KEY_ITERATIONS), await crypto.subtle.exportKey('raw', key), lockContext(userId, way))
  return { salt: toBase64(salt), iterations: KEY_ITERATIONS, key: locked }
}
/** Null when the secret is not the right one. */
export async function unlockKey(locked: LockedKey, secret: string, userId: string, way: Way) {
  const raw = await unseal(await keyFrom(secret, fromBase64(locked.salt), locked.iterations), locked.key, lockContext(userId, way))
  return raw && importKey(raw, true)
}
/** The same key as this browser may remember it: it works, but nobody can take it out. */
export const keepable = async (key: CryptoKey) => importKey(await crypto.subtle.exportKey('raw', key), false)

const noteContext = (userId: string, noteId: string) => `whitespring:private-note:${userId}:${noteId}`
export const encryptNote = (key: CryptoKey, text: string, userId: string, noteId: string) => seal(key, encode(text), noteContext(userId, noteId))
export async function decryptNote(key: CryptoKey, ciphertext: string, userId: string, noteId: string) {
  const plain = await unseal(key, ciphertext, noteContext(userId, noteId))
  return plain && new TextDecoder().decode(plain)
}

/** Digits and capitals that are not mistaken for each other on paper (no I, L, O or U). */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
/** 28 characters of 5 bits: 140 bits nobody can guess. */
export const createRecoveryCode = () => Array.from(random(28), byte => CODE_ALPHABET[byte % 32]).join('').replace(/.{4}(?=.)/g, '$&-')
/** The code as it was created, however it was copied. */
export const readRecoveryCode = (typed: string) => typed.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '')
