// Outbound HTTP to addresses chosen by users or clients (OAuth client documents, CalDAV servers): HTTPS only, never
// inside the private network (checked for every hop after DNS resolution), redirects followed by hand, with a timeout.
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

/** Private, loopback, link-local, carrier-grade NAT, multicast and unique-local addresses. */
export function privateAddress(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number]
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  }
  const v = ip.toLowerCase()
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:')
}

export class UnsafeUrlError extends Error {}

export async function assertPublicHttps(url: string) {
  let u: URL
  try { u = new URL(url) }
  catch { throw new UnsafeUrlError('invalid_url') }
  if (u.protocol !== 'https:' || u.username || u.password) throw new UnsafeUrlError('https_only')
  const host = u.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (!addresses.length || addresses.some(a => privateAddress(a.address))) throw new UnsafeUrlError('private_address')
}

/** fetch() for user-chosen hosts: every hop checked, at most `maxRedirects`, keeps method and body (WebDAV). */
export async function safeFetch(input: string | URL | Request, init: RequestInit = {}, opts: { maxRedirects?: number, timeoutMs?: number } = {}) {
  let url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const signal = init.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 15_000)
  for (let hop = 0; hop <= (opts.maxRedirects ?? 5); hop++) {
    await assertPublicHttps(url)
    const res = await fetch(url, { ...init, redirect: 'manual', signal })
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!location) return res
    url = new URL(location, url).toString()
  }
  throw new UnsafeUrlError('too_many_redirects')
}
