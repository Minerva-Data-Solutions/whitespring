// The person of the team a client is told to talk to (client-portal B28): active, a person (never an agent or a client)
// and one who sees the project. Checked when prepared, when published and every time it is shown.
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { projects, user } from '../../database/schema'
import { loadActor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { fail } from '../errors'

/** Null when there is none, or when the person can no longer be it. */
export async function findContact(db: DbOrTx, projectId: string, userId: string | null) {
  if (!userId) return null
  const person = await loadActor(userId, db).catch(() => null)
  if (!person || person.role === 'client' || person.kind !== 'person') return null
  const [found] = await db.select({ name: user.name, email: user.email }).from(user)
    .innerJoin(projects, and(eq(projects.id, projectId), projectVisible(person))).where(eq(user.id, userId))
  return found ?? null
}

export async function requireContact(db: DbOrTx, projectId: string, userId: string) {
  if (!await findContact(db, projectId, userId)) fail(400, 'invalid_contact')
}

/** Who can be chosen for a project, by name. */
export async function contactChoices(db: DbOrTx, projectId: string) {
  const team = await db.select({ id: user.id, name: user.name }).from(user)
    .where(and(inArray(user.role, ['admin', 'member']), eq(user.kind, 'person'), sql`coalesce(${user.banned}, false) = false`))
    .orderBy(asc(user.name), asc(user.id))
  const choices = []
  // One after another: inside a transaction there is a single connection.
  for (const p of team) if (await findContact(db, projectId, p.id)) choices.push(p)
  return choices
}
