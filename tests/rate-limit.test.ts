// v0.4.0 OR-1: per-token request limits (product/specs/agents-mcp.md, M1–M3).
import { sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { apiRateWindows } from '../server/database/schema'
import { createOwnToken } from '../server/services/access/tokens'
import { consumeRate, rateLimits } from '../server/services/access/rate-limit'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function tokenId() {
  const u = await makeUser('member', 'Ana')
  return (await createOwnToken(u, { name: 't', scope: 'write', expiresInDays: 1 })).id
}

describe('OR-1 per-token rate limits', () => {
  it('defaults: 600 reads and 120 writes per minute, overridable by environment', () => {
    expect(rateLimits({})).toEqual({ read: 600, write: 120 })
    expect(rateLimits({ API_RATE_READ_PER_MINUTE: '10', API_RATE_WRITE_PER_MINUTE: '2' })).toEqual({ read: 10, write: 2 })
    expect(rateLimits({ API_RATE_READ_PER_MINUTE: 'nope', API_RATE_WRITE_PER_MINUTE: '-1' })).toEqual({ read: 600, write: 120 })
  })

  it('M1 the write after the limit gets 429 rate_limited with retryAfter; reads keep their own budget', async () => {
    const id = await tokenId()
    const limits = { read: 5, write: 2 }
    const first = await consumeRate(id, 'write', limits)
    expect(first).toMatchObject({ limit: 2, remaining: 1 })
    await consumeRate(id, 'write', limits)
    const err = await consumeRate(id, 'write', limits).then(() => null, (e: { statusCode: number, data: { code: string, retryAfter: number } }) => e)
    expect(err!.statusCode).toBe(429)
    expect(err!.data.code).toBe('rate_limited')
    expect(err!.data.retryAfter).toBeGreaterThan(0)
    expect(err!.data.retryAfter).toBeLessThanOrEqual(60)
    expect((await consumeRate(id, 'read', limits)).remaining).toBe(4)
  })

  it('M2 the reported numbers are coherent and the window resets', async () => {
    const id = await tokenId()
    const r = await consumeRate(id, 'read', { read: 3, write: 1 })
    expect(r.limit).toBe(3)
    expect(r.remaining).toBe(2)
    expect(r.reset).toBeGreaterThan(0)
    expect(r.reset).toBeLessThanOrEqual(60)
    // An old window (previous minute) does not count.
    await getDb().execute(sql`update ${apiRateWindows} set window_start = window_start - interval '1 minute'`)
    expect((await consumeRate(id, 'read', { read: 3, write: 1 })).remaining).toBe(2)
  })

  it('M3 concurrent requests never exceed the limit', async () => {
    const id = await tokenId()
    const limits = { read: 10, write: 10 }
    const results = await Promise.allSettled(Array.from({ length: 25 }, () => consumeRate(id, 'write', limits)))
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(10)
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(15)
  })

  it('windows older than an hour are cleaned up when a token opens a new window', async () => {
    const id = await tokenId()
    await consumeRate(id, 'read', { read: 5, write: 5 })
    await getDb().execute(sql`update ${apiRateWindows} set window_start = window_start - interval '2 hours'`)
    await consumeRate(id, 'read', { read: 5, write: 5 })
    const rows = await getDb().select().from(apiRateWindows)
    expect(rows).toHaveLength(1)
    await expectFail(Promise.reject(Object.assign(new Error('x'), { statusCode: 429, data: { code: 'rate_limited' } })), 429, 'rate_limited')
  })
})
