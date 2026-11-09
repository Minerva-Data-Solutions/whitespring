import './env'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'

// Requires `bun run test:db:up` (compose.test.yaml). Applies migrations once per run.
export default async function () {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  await migrate(drizzle({ client: pool }), { migrationsFolder: './server/database/migrations' })
  await pool.end()
}
