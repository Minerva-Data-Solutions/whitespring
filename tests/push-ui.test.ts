// installable-app OR-7: what the «notifications on this device» card says, decided from facts about the installation
// and the browser, and the key conversions `pushManager.subscribe` needs. No browser API in here.
import { describe, expect, it } from 'vitest'
import { base64UrlToBytes, bytesToBase64Url, pushState, type PushFacts } from '../app/utils/push'

const ready: PushFacts = { configured: true, workerMode: 'push', dev: false, supported: true, iosTab: false, permission: 'default', subscribed: false }

describe('push on this device (installable-app OR-7)', () => {
  it('offers to turn it on only where it can work, and says why where it cannot', () => {
    expect(pushState(ready)).toBe('off')
    expect(pushState({ ...ready, permission: 'granted', subscribed: true })).toBe('on')
    // The installation comes first: without keys nothing else matters.
    expect(pushState({ ...ready, configured: false, supported: false, permission: 'denied' })).toBe('not_configured')
    expect(pushState({ ...ready, workerMode: 'off' })).toBe('worker_off')
    expect(pushState({ ...ready, dev: true })).toBe('dev')
    // An iPhone or iPad in a browser tab has no Push API: the answer is to install the app, not «not supported».
    expect(pushState({ ...ready, supported: false, iosTab: true })).toBe('ios_install')
    expect(pushState({ ...ready, supported: false })).toBe('unsupported')
    expect(pushState({ ...ready, permission: 'denied' })).toBe('denied')
  })

  it('a subscription the browser has lost, or without permission, is not «on»', () => {
    expect(pushState({ ...ready, permission: 'granted', subscribed: false })).toBe('off')
    expect(pushState({ ...ready, permission: 'default', subscribed: true })).toBe('off')
    expect(pushState({ ...ready, permission: 'denied', subscribed: true })).toBe('denied')
  })

  it('converts the server key (base64url, unpadded) to the bytes the browser wants, and back', () => {
    // The RFC 8292 §2.3 example key: an uncompressed P-256 point is 65 octets and starts with 0x04.
    const key = 'BA1Hxzyi1RUM1b5wjxsn7nGxAszw2u61m164i3MrAIxHF6YK5h4SDYic-dRuU_RCPCfA5aq9ojSwk5Y2EmClBPs'
    const bytes = base64UrlToBytes(key)
    expect(bytes.length).toBe(65)
    expect(bytes[0]).toBe(4)
    expect(bytesToBase64Url(bytes)).toBe(key)
    expect(bytesToBase64Url(bytes.buffer)).toBe(key)
    expect([...base64UrlToBytes('-_8')]).toEqual([251, 255])
    expect(bytesToBase64Url(null)).toBe('')
  })
})
