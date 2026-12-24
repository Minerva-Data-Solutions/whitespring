// The person of the team a client is told to talk to (client-portal B28): active, a person (never an agent or a client)
// and one who sees the project. Checked when prepared, when published and every time it is shown.
import { and, asc, eq } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { projects, user } from '../../database/schema'
import { activePeople, loadActor } from '../access/actor'
import { projectSeenBy, projectVisible } from '../access/scope'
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

/** Who can be chosen for a project, by name: whoever `findContact` accepts, in one query. */
export function contactChoices(db: DbOrTx, projectId: string) {
  return db.select({ id: user.id, name: user.name }).from(user)
    .innerJoin(projects, and(eq(projects.id, projectId), projectSeenBy(user.id)))
    .where(activePeople()).orderBy(asc(user.name), asc(user.id))
}
