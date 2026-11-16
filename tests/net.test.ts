import { afterEach, describe, expect, it } from 'vitest'
import { assertPublicHttps, privateAddress, resolver, safeFetch, UnsafeUrlError } from '../server/services/net'

const realLookup = resolver.lookup
afterEach(() => { resolver.lookup = realLookup })

describe('outbound address guard', () => {
  it('refuses reserved IPv4 and IPv6 ranges and keeps public unicast', () => {
    for (const ip of ['0.0.0.0', '10.1.2.3', '127.0.0.1', '100.64.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1',
      '192.0.0.8', '192.0.2.10', '198.18.0.1', '198.19.255.255', '198.51.100.7', '203.0.113.9', '224.0.0.1', '240.0.0.1',
      '255.255.255.255', '::', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fc00::1', 'fd12::1', 'fe80::1', 'fec0::1',
      'ff02::1', '64:ff9b::a00:1', '2002:a00:1::1', '2001:db8::1', '100::1']) {
      expect(privateAddress(ip), ip).toBe(true)
    }
    for (const ip of ['93.184.215.14', '1.1.1.1', '172.32.0.1', '198.20.0.1', '2a00:1450:4003:80e::200e', '2606:4700::1111']) {
      expect(privateAddress(ip), ip).toBe(false)
    }
  })

  it('rejects http, credentials in the URL and literal private addresses before resolving', async () => {
    let calls = 0
    resolver.lookup = async () => { calls++; return [{ address: '93.184.215.14', family: 4 }] }
    await expect(assertPublicHttps('http://example.com/')).rejects.toThrow('https_only')
    await expect(assertPublicHttps('https://user:pw@example.com/')).rejects.toThrow('https_only')
    await expect(assertPublicHttps('https://[::1]/')).rejects.toThrow('private_address')
    await expect(assertPublicHttps('https://10.0.0.5/')).rejects.toThrow('private_address')
    expect(calls).toBe(0)
  })

  it('refuses a name that resolves to any private address', async () => {
    resolver.lookup = async () => [{ address: '93.184.215.14', family: 4 }, { address: '10.0.0.5', family: 4 }]
    await expect(assertPublicHttps('https://mixed.example/')).rejects.toThrow('private_address')
  })

  it('DNS rebinding: a public answer at the check and a private one at connection time never connects', async () => {
    const answers = ['93.184.215.14', '127.0.0.1']
    const seen: string[] = []
    resolver.lookup = async (host) => {
      seen.push(host)
      const address = answers.shift() ?? '127.0.0.1'
      return [{ address, family: 4 }]
    }
    const err = await safeFetch('https://rebind.example/secret', {}, { timeoutMs: 5_000 }).catch(e => e)
    expect(err).toBeInstanceOf(UnsafeUrlError)
    expect(err.message).toBe('private_address')
    // Resolved once by the early check and once by the socket; the socket's answer was the one refused.
    expect(seen).toEqual(['rebind.example', 'rebind.example'])
  })
})
