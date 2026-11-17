import { and, asc, eq, inArray, or, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { user, workAreaMembers, workAreas } from '../database/schema'
import { requireAdmin, requireInternalUser, type Actor } from './access/actor'
import { visibleAreaIds } from './access/scope'
import { audit } from './audit'
import { notFound } from './errors'

/**
 * Areas the actor can see listed. Members: areas whose content they see. Admin: additionally every business
 * area's name and members (to manage them) — never another user's personal area (decision 05).
 */
export async function listAreas(actor: Actor) {
  const db = getDb()
  const where = actor.role === 'admin'
    ? or(eq(workAreas.kind, 'business'), and(eq(workAreas.kind, 'personal'), eq(workAreas.ownerUserId, actor.userId)))
    : sql`${workAreas.id} in (${visibleAreaIds(actor)})`
  const areas = await db.select().from(workAreas).where(where).orderBy(asc(workAreas.kind), asc(workAreas.name))
  const ids = areas.filter(a => a.kind === 'business').map(a => a.id)
  const members = ids.length
    ? await db.select({ areaId: workAreaMembers.areaId, userId: user.id, name: user.name })
      .from(workAreaMembers).innerJoin(user, eq(user.id, workAreaMembers.userId)).where(inArray(workAreaMembers.areaId, ids))
    : []
  return areas.map(a => ({
    id: a.id, name: a.name, kind: a.kind, visibility: a.visibility, archivedAt: a.archivedAt,
    isMember: a.kind === 'personal' || members.some(m => m.areaId === a.id && m.userId === actor.userId),
    members: members.filter(m => m.areaId === a.id).map(m => ({ userId: m.userId, name: m.name })),
  }))
}

async function businessArea(id: string) {
  const [a] = await getDb().select().from(workAreas).where(eq(workAreas.id, id))
  if (!a || a.kind !== 'business') notFound()
  return a!
}

export async function createArea(actor: Actor, input: { name: string, visibility: 'members' | 'all_internal' }) {
  requireAdmin(actor)
  return getDb().transaction(async (tx) => {
    const [a] = await tx.insert(workAreas).values({ name: input.name, kind: 'business', visibility: input.visibility }).returning()
    await tx.insert(workAreaMembers).values({ areaId: a!.id, userId: actor.userId })
    await audit(tx, actor, 'area.create', 'area', a!.id, { visibility: input.visibility })
    return a!
  })
}

export async function updateArea(actor: Actor, id: string, patch: { name?: string, visibility?: 'members' | 'all_internal', archived?: boolean }) {
  requireAdmin(actor)
  await businessArea(id)
  const { archived, ...rest } = patch
  const [a] = await getDb().update(workAreas)
    .set({ ...rest, ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }), updatedAt: new Date() })
    .where(eq(workAreas.id, id)).returning()
  await audit(getDb(), actor, archived ? 'area.archive' : 'area.update', 'area', id, { fields: Object.keys(patch) })
  // Closing an area to members only: its tasks leave company goals (quick-list-goals 04).
  if (patch.visibility === 'members') await (await import('./goals/goals')).unlinkHiddenTasks(getDb(), actor, { areaId: id })
  return a!
}

/** Admin manages membership of business areas, including adding themself (audited, visible to members). */
export async function setAreaMember(actor: Actor, areaId: string, userId: string, member: boolean) {
  requireAdmin(actor)
  await businessArea(areaId)
  const db = getDb()
  if (member) {
    await requireInternalUser(db, userId)
    await db.insert(workAreaMembers).values({ areaId, userId }).onConflictDoNothing()
  }
  else {
    await db.delete(workAreaMembers).where(and(eq(workAreaMembers.areaId, areaId), eq(workAreaMembers.userId, userId)))
  }
  await audit(db, actor, member ? 'area.member_add' : 'area.member_remove', 'area', areaId, { userId })
}
