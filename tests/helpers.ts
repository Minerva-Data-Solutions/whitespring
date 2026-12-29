import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect } from 'vitest'
import type { CardPlace } from '../shared/utils/well-done'
import { getDb } from '../server/database'
import { account, user } from '../server/database/schema'
import { ensureInternalProfile, loadActor, type Actor, type Role } from '../server/services/access/actor'
import { getAuth } from '../server/services/auth'
import { getCard, placeCard } from '../server/services/well-done/cards'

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

/** What that person signs in with. */
export async function givePassword({ userId }: Actor, password: string) {
  const { password: passwords } = await getAuth().$context
  await getDb().insert(account).values({ id: randomUUID(), accountId: userId, providerId: 'credential', userId, password: await passwords.hash(password) })
}

export async function expectFail(p: Promise<unknown>, statusCode: number, code?: string) {
  const err = await p.then(() => null, (e: unknown) => e as { statusCode?: number, data?: { code?: string } })
  expect(err, 'expected the call to fail').not.toBeNull()
  expect(err!.statusCode).toBe(statusCode)
  if (code) expect(err!.data?.code).toBe(code)
}

/** The optimistic version of an hourly-price scope (company = null), as GET /hourly-prices returns it. */
export async function priceVersion(clientId: string | null = null) {
  const r = await getDb().execute<{ v: number }>(sql`select coalesce(sum(version), 0)::int as v from hourly_prices where client_id is not distinct from ${clientId}`)
  return r.rows[0]!.v
}

/** Decides about a card from where it is now, as a screen just read does (`placeCard` alone tests an old one). */
export async function decideCard(actor: Actor, id: string, place: CardPlace, version = 1) {
  const seen = await getCard(actor, id).catch(() => null)
  return placeCard(actor, id, { place, placedAt: seen?.placedAt ?? null, version })
}
