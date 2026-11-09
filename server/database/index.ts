import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from './schema'

export { schema }

function connect(url: string) {
  return drizzle({ client: new pg.Pool({ connectionString: url, max: 10 }), schema })
}

export type Db = ReturnType<typeof connect>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type DbOrTx = Db | Tx

let db: Db | undefined

/** Shared Drizzle client. Reads DATABASE_URL (Nitro runtime env or test env). */
export function getDb(): Db {
  if (!db) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL is required')
    db = connect(url)
  }
  return db
}

export async function closeDb() {
  await db?.$client.end()
  db = undefined
}
