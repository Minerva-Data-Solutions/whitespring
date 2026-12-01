import { getRequestIP, type H3Event } from 'h3'
import { fail } from '../services/errors'

// ponytail: in-memory fixed window, valid for the single-replica deployment. Upgrade path: a Postgres-backed counter.
const hits = new Map<string, { n: number, until: number }>()

export function rateLimit(event: H3Event, bucket: string, max: number, windowMs: number) {
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  const key = `${bucket}:${ip}`
  const now = Date.now()
  const cur = hits.get(key)
  if (!cur || cur.until < now) {
    hits.set(key, { n: 1, until: now + windowMs })
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.until < now) hits.delete(k)
    return
  }
  if (++cur.n > max) fail(429, 'rate_limited')
}
