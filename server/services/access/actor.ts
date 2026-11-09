import { and, eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { getDb, type DbOrTx } from '../../database'
import { internalMemberships, user, workAreas } from '../../database/schema'
import { getAuth } from '../auth'
import { fail } from '../errors'

export type Role = 'admin' | 'member'
export interface Actor {
  userId: string
  role: Role
  canViewFinance: boolean
  canPublish: boolean
  canEditOthersTime: boolean
}

/** Every internal user has a membership row and exactly one personal area. Idempotent. */
export async function ensureInternalProfile(db: DbOrTx, userId: string, role: Role) {
  const isAdmin = role === 'admin'
  await db.insert(internalMemberships)
    .values({ userId, canViewFinance: isAdmin, canPublish: isAdmin, canEditOthersTime: isAdmin })
    .onConflictDoNothing()
  await db.insert(workAreas).values({ name: 'Personal', kind: 'personal', ownerUserId: userId }).onConflictDoNothing()
}

/** Canonical actor from the database. Never trusts role or flags sent by the browser. */
export async function loadActor(userId: string, db: DbOrTx = getDb()): Promise<Actor> {
  const [u] = await db.select({ role: user.role, banned: user.banned }).from(user).where(eq(user.id, userId))
  if (!u || u.banned) fail(401, 'unauthenticated')
  if (u.role !== 'admin' && u.role !== 'member') fail(403, 'forbidden')
  const role = u.role as Role
  let [m] = await db.select().from(internalMemberships).where(eq(internalMemberships.userId, userId))
  if (!m) {
    await ensureInternalProfile(db, userId, role)
    ;[m] = await db.select().from(internalMemberships).where(eq(internalMemberships.userId, userId))
  }
  return { userId, role, canViewFinance: m!.canViewFinance, canPublish: m!.canPublish, canEditOthersTime: m!.canEditOthersTime }
}

export async function requireActor(event: H3Event): Promise<Actor> {
  if (event.context.actor) return event.context.actor as Actor
  const session = await getAuth().api.getSession({ headers: event.headers })
  if (!session) fail(401, 'unauthenticated')
  const actor = await loadActor(session.user.id)
  event.context.actor = actor
  return actor
}

/**
 * The user must be an internal person (admin or member). Deactivated people are refused unless `allowInactive`
 * (e.g. correcting the past hours of someone who left).
 */
export async function requireInternalUser(db: DbOrTx, userId: string, opts: { allowInactive?: boolean } = {}) {
  const [u] = await db.select({ role: user.role, banned: user.banned }).from(user).where(eq(user.id, userId))
  if (!u || (u.role !== 'admin' && u.role !== 'member') || (u.banned && !opts.allowInactive)) fail(400, 'invalid_user')
}

export function requireAdmin(actor: Actor) {
  if (actor.role !== 'admin') fail(403, 'forbidden')
}

export async function personalAreaId(db: DbOrTx, userId: string) {
  const [a] = await db.select({ id: workAreas.id }).from(workAreas).where(and(eq(workAreas.ownerUserId, userId), eq(workAreas.kind, 'personal')))
  return a?.id
}
