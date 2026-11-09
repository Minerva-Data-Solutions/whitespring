import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect } from 'vitest'
import { getDb } from '../server/database'
import { user } from '../server/database/schema'
import { ensureInternalProfile, loadActor, type Role } from '../server/services/access/actor'

export async function resetDb() {
  const db = getDb()
  const { rows } = await db.execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public'`)
  await db.execute(sql.raw(`truncate ${rows.map(r => `"${r.tablename}"`).join(', ')} restart identity cascade`))
  await db.execute(sql`insert into instance_settings (id) values (1)`)
}

/** Test fixture: an internal user that exists without going through invitations. */
export async function makeUser(role: Role = 'member', name = 'User') {
  const id = randomUUID()
  const db = getDb()
  await db.insert(user).values({ id, name, email: `${id}@example.test`, role })
  await ensureInternalProfile(db, id, role)
  return loadActor(id)
}

export async function expectFail(p: Promise<unknown>, statusCode: number, code?: string) {
  const err = await p.then(() => null, (e: unknown) => e as { statusCode?: number, data?: { code?: string } })
  expect(err, 'expected the call to fail').not.toBeNull()
  expect(err!.statusCode).toBe(statusCode)
  if (code) expect(err!.data?.code).toBe(code)
}
