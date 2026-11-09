import { sql } from 'drizzle-orm'
import { getDb } from '../database'
import journal from '../database/migrations/meta/_journal.json'

// Readiness: database reachable and every bundled migration applied. Never leaks error details.
export default defineEventHandler(async (event) => {
  try {
    const rows = await getDb().execute<{ n: number }>(sql`select count(*)::int as n from drizzle.__drizzle_migrations`)
    if ((rows.rows[0]?.n ?? 0) < journal.entries.length) throw new Error('pending migrations')
    return { status: 'ready' }
  }
  catch (err) {
    console.error('[ready] not ready', err instanceof Error ? err.message : err)
    setResponseStatus(event, 503)
    return { status: 'unavailable' }
  }
})
