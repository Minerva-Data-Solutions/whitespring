// Per-token request limits (v0.4.0, agents-mcp ticket 05). Fixed one-minute windows in PostgreSQL, counted with one
// atomic UPSERT, so concurrent requests and several app replicas never exceed the limit. Browser sessions are not
// limited here (sign-in has its own limit).
import { and, eq, lt, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { apiRateWindows } from '../../database/schema'
import { fail } from '../errors'

export type RateKind = 'read' | 'write'
export interface RateLimits { read: number, write: number }
export interface RateState { limit: number, remaining: number, /** Seconds until the window resets. */ reset: number }

const positive = (v: string | undefined, fallback: number) => {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : fallback
}

/** Limits per minute and token. Defaults 600 reads / 120 writes; overridable per installation. */
export function rateLimits(env: Record<string, string | undefined> = process.env): RateLimits {
  return { read: positive(env.API_RATE_READ_PER_MINUTE, 600), write: positive(env.API_RATE_WRITE_PER_MINUTE, 120) }
}

/** Count one request; 429 `rate_limited` (with `retryAfter` seconds) once the window's budget is spent. */
export async function consumeRate(tokenId: string, kind: RateKind, limits: RateLimits = rateLimits()): Promise<RateState> {
  const db = getDb()
  const [row] = await db.execute<{ count: number, reset: number }>(sql`
    insert into ${apiRateWindows} (token_id, window_start, kind, count)
    values (${tokenId}, date_trunc('minute', now()), ${kind}, 1)
    on conflict (token_id, window_start, kind) do update set count = ${apiRateWindows.count} + 1
    returning count, ceil(extract(epoch from date_trunc('minute', now()) + interval '1 minute' - now()))::int as reset`).then(r => r.rows)
  const limit = limits[kind]
  const state = { limit, remaining: Math.max(0, limit - row!.count), reset: Math.max(1, row!.reset) }
  // First request of a new window: drop this token's windows older than an hour.
  if (row!.count === 1) await db.delete(apiRateWindows).where(and(eq(apiRateWindows.tokenId, tokenId), lt(apiRateWindows.windowStart, sql`now() - interval '1 hour'`)))
  if (row!.count > limit) fail(429, 'rate_limited', { retryAfter: state.reset, limit, remaining: 0, reset: state.reset })
  return state
}
