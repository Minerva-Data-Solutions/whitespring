// Applies pending versioned migrations. Never seeds, never drops. Used by the one-shot `migrate` service.
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('[migrate] DATABASE_URL is required')
  process.exit(1)
}
const migrationsFolder = process.env.MIGRATIONS_DIR ?? './server/database/migrations'
const pool = new pg.Pool({ connectionString: url, max: 1 })
try {
  await migrate(drizzle({ client: pool }), { migrationsFolder })
  console.log('[migrate] migrations up to date')
}
catch (err) {
  console.error('[migrate] failed', err instanceof Error ? err.message : err)
  process.exitCode = 1
}
finally {
  await pool.end()
}
