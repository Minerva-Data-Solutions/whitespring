// Outbound HTTP to addresses chosen by users or clients (OAuth client documents, CalDAV servers, webhooks): HTTPS only,
// never inside the private network, redirects followed by hand, with a timeout.
//
// The address check happens where the connection is made: the socket connects to the address that was just resolved
// and checked, so a DNS answer that changes between the check and the connection (DNS rebinding) cannot reach an
// internal address. `assertPublicHttps` is an early, friendlier check; the connection guard is the one that counts.
import { lookup as dnsLookup } from 'node:dns/promises'
import type { LookupAddress } from 'node:dns'
import { isIP } from 'node:net'
import { Agent, fetch as undiciFetch } from 'undici'

function ipv4Reserved(ip: string) {
  const [a, b, c] = ip.split('.').map(Number) as [number, number, number]
  return a === 0 || a === 10 || a === 127 || a >= 224 // this network, private, loopback, multicast, reserved, broadcast
    || (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT
    || (a === 169 && b === 254) // link-local
    || (a === 172 && b >= 16 && b <= 31) // private
    || (a === 192 && b === 168) // private
    || (a === 192 && b === 0 && (c === 0 || c === 2)) // IETF protocol assignments, TEST-NET-1
    || (a === 198 && (b === 18 || b === 19)) // benchmarking
    || (a === 198 && b === 51 && c === 100) // TEST-NET-2
    || (a === 203 && b === 0 && c === 113) // TEST-NET-3
}

/** Any address that is not ordinary public unicast: private, loopback, link-local, reserved, documentation, multicast. */
export function privateAddress(ip: string) {
  if (isIP(ip) === 4) return ipv4Reserved(ip)
  const v = ip.toLowerCase()
  return v.startsWith('::') // unspecified, loopback, IPv4-compatible and IPv4-mapped (::ffff:)
    || v.startsWith('fc') || v.startsWith('fd') // unique local
    || v.startsWith('fe') // link-local and site-local
    || v.startsWith('ff') // multicast
    || v.startsWith('64:ff9b:') // NAT64 (can reach IPv4 inside)
    || v.startsWith('2002:') // 6to4 (embeds an IPv4 address)
    || v.startsWith('2001:db8:') || v.startsWith('100::') // documentation, discard-only
}

export class UnsafeUrlError extends Error {}

/** DNS resolution used by both checks; replaceable in tests. */
export const resolver = {
  lookup: (host: string): Promise<LookupAddress[]> => dnsLookup(host, { all: true }),
}

async function publicAddresses(host: string) {
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolver.lookup(host)
  if (!addresses.length || addresses.some(a => privateAddress(a.address))) throw new UnsafeUrlError('private_address')
  return addresses
}

export async function assertPublicHttps(url: string) {
  let u: URL
  try { u = new URL(url) }
  catch { throw new UnsafeUrlError('invalid_url') }
  if (u.protocol !== 'https:' || u.username || u.password) throw new UnsafeUrlError('https_only')
  await publicAddresses(u.hostname.replace(/^\[|\]$/g, ''))
}

type LookupCallback = (err: Error | null, address: string | LookupAddress[], family?: number) => void

/** `lookup` for the socket: resolves once, refuses any reserved address and hands the checked addresses to connect(). */
function guardedLookup(hostname: string, options: { all?: boolean }, callback: LookupCallback) {
  publicAddresses(hostname).then(
    (addresses) => {
      if (options?.all) callback(null, addresses)
      else callback(null, addresses[0]!.address, addresses[0]!.family)
    },
    (err: Error) => callback(err, ''),
  )
}

const guardedAgent = new Agent({ connect: { lookup: guardedLookup as never } })

function unsafeCause(err: unknown): UnsafeUrlError | undefined {
  for (let e: unknown = err; e instanceof Error; e = e.cause) if (e instanceof UnsafeUrlError) return e
}

/** fetch() for user-chosen hosts: every hop checked at connection time, at most `maxRedirects`, keeps method and body (WebDAV). */
export async function safeFetch(input: string | URL | Request, init: RequestInit = {}, opts: { maxRedirects?: number, timeoutMs?: number } = {}): Promise<Response> {
  let url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const signal = init.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 15_000)
  for (let hop = 0; hop <= (opts.maxRedirects ?? 5); hop++) {
    await assertPublicHttps(url)
    let res: Response
    try {
      res = await undiciFetch(url, { ...init, redirect: 'manual', signal, dispatcher: guardedAgent } as never) as unknown as Response
    }
    catch (err) {
      throw unsafeCause(err) ?? err
    }
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!location) return res
    url = new URL(location, url).toString()
  }
  throw new UnsafeUrlError('too_many_redirects')
}
