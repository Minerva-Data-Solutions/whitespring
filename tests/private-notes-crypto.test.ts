// v0.49.0 OR-3 (well-done 01): what the browser does with a private note before the server sees it.
import { beforeAll, describe, expect, it } from 'vitest'
import { createNotesKey, createRecoveryCode, decryptNote, encryptNote, keepable, lockKey, readRecoveryCode, unlockKey } from '../app/utils/private-notes/crypto'
import { KEY_ITERATIONS } from '../shared/utils/well-done'

const NOTE = '0b2b0a1c-7a44-4d0c-9d38-0c3c0f1c2a11'
let key: CryptoKey
beforeAll(async () => { key = await createNotesKey() })

describe('a note', () => {
  it('opens with its key and says nothing without it', async () => {
    const text = 'Avui he sabut dir que no ✨'
    const ciphertext = await encryptNote(key, text, 'ana', NOTE)
    expect(Buffer.from(ciphertext, 'base64').toString('utf8')).not.toContain('sabut')
    expect(await decryptNote(key, ciphertext, 'ana', NOTE)).toBe(text)
    expect(await decryptNote(await createNotesKey(), ciphertext, 'ana', NOTE)).toBeNull()
  })

  it('is never encrypted twice the same way', async () => {
    expect(await encryptNote(key, 'igual', 'ana', NOTE)).not.toBe(await encryptNote(key, 'igual', 'ana', NOTE))
  })

  it('no longer opens once it is changed, or put in the place of another note or person', async () => {
    const ciphertext = await encryptNote(key, 'meva', 'ana', NOTE)
    const bytes = Buffer.from(ciphertext, 'base64')
    bytes[bytes.length - 1]! ^= 1
    expect(await decryptNote(key, bytes.toString('base64'), 'ana', NOTE)).toBeNull()
    expect(await decryptNote(key, ciphertext, 'ana', crypto.randomUUID())).toBeNull()
    expect(await decryptNote(key, ciphertext, 'bru', NOTE)).toBeNull()
    expect(await decryptNote(key, 'not base64 !', 'ana', NOTE)).toBeNull()
  })
})

describe('the key', () => {
  it('opens with the password and with the recovery code, each its own way and only for its person', async () => {
    const code = createRecoveryCode(), ciphertext = await encryptNote(key, 'hola', 'ana', NOTE)
    const byPassword = await lockKey(key, 'contrasenya llarga', 'ana', 'password'), byRecovery = await lockKey(key, readRecoveryCode(code), 'ana', 'recovery')
    for (const [locked, secret, way] of [[byPassword, 'contrasenya llarga', 'password'], [byRecovery, readRecoveryCode(code), 'recovery']] as const) {
      expect(await decryptNote((await unlockKey(locked, secret, 'ana', way))!, ciphertext, 'ana', NOTE)).toBe('hola')
    }
    expect(await unlockKey(byPassword, 'contrasenya llargA', 'ana', 'password')).toBeNull()
    expect(await unlockKey(byPassword, 'contrasenya llarga', 'bru', 'password')).toBeNull()
    expect(await unlockKey(byPassword, 'contrasenya llarga', 'ana', 'recovery')).toBeNull()
  })

  it('is locked with a salt of its own and the agreed rounds', async () => {
    const [one, other] = await Promise.all([lockKey(key, 'igual', 'ana', 'password'), lockKey(key, 'igual', 'ana', 'password')])
    expect(one.iterations).toBe(KEY_ITERATIONS)
    expect(one.salt).not.toBe(other.salt)
  })

  it('opens however the system composes an accent', async () => {
    const locked = await lockKey(key, 'cançó', 'ana', 'password')
    expect(await unlockKey(locked, 'cançó'.normalize('NFD'), 'ana', 'password')).not.toBeNull()
  })

  it('cannot be taken out of the browser that remembers it', async () => {
    const kept = await keepable(key)
    expect(kept.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('raw', kept)).rejects.toThrow()
    expect(await decryptNote(kept, await encryptNote(key, 'hola', 'ana', NOTE), 'ana', NOTE)).toBe('hola')
  })
})

describe('the recovery code', () => {
  it('is long, in groups, and read back however it was copied', () => {
    const code = createRecoveryCode()
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/)
    expect(code).not.toBe(createRecoveryCode())
    expect(readRecoveryCode(` ${code.toLowerCase().replaceAll('-', ' ')}\n`)).toBe(code.replaceAll('-', ''))
    expect(readRecoveryCode('o1iL')).toBe('0111')
  })
})
