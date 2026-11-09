import { and, asc, desc, eq, ilike, inArray, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import {
  budgetRevisions, clientAccounts, externalRefs, legalEntities, milestones, projectMembers, projects, user, workAreas,
} from '../database/schema'
import type { PROJECT_STATUSES } from '../database/schema/work'
import { requireInternalUser, type Actor } from './access/actor'
import { projectVisible, visibleAreaIds } from './access/scope'
import { audit } from './audit'
import { fail, notFound, pgCode } from './errors'
import { getSettings } from './settings'

type Status = typeof PROJECT_STATUSES[number]

/** Today's date (YYYY-MM-DD) in `timeZone`, not in UTC. */
export function civilDate(timeZone: string, at = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}
type Budget = { agreedAmount: string | null, budgetMinutes: number | null, revision: number, effectiveDate: string }

/** Agreed amounts are financial data: only actors with the finance permission ever receive them. */
function budgetView(actor: Actor, b: Budget | undefined) {
  if (!b) return null
  return { revision: b.revision, budgetMinutes: b.budgetMinutes, effectiveDate: b.effectiveDate, ...(actor.canViewFinance ? { agreedAmount: b.agreedAmount } : {}) }
}

async function budgets(db: DbOrTx, projectIds: string[]) {
  if (!projectIds.length) return new Map<string, { initial: Budget, current: Budget }>()
  const rows = await db.select().from(budgetRevisions).where(inArray(budgetRevisions.projectId, projectIds)).orderBy(asc(budgetRevisions.revision))
  const map = new Map<string, { initial: Budget, current: Budget }>()
  for (const r of rows) {
    const prev = map.get(r.projectId)
    map.set(r.projectId, { initial: prev?.initial ?? r, current: r })
  }
  return map
}

/** Loads a project the actor can see, or 404 (never 403: existence is not revealed). */
export async function requireVisibleProject(actor: Actor, id: string, db: DbOrTx = getDb()) {
  const [p] = await db.select().from(projects).where(and(eq(projects.id, id), projectVisible(actor)))
  return p ?? notFound()
}

export interface ProjectFilter { status?: Status[], areaId?: string, clientId?: string, q?: string }

export async function listProjects(actor: Actor, f: ProjectFilter = {}) {
  const db = getDb()
  const rows = await db.select({
    id: projects.id, name: projects.name, status: projects.status, dueDate: projects.dueDate, currency: projects.currency,
    areaId: projects.areaId, areaName: workAreas.name, areaKind: workAreas.kind, clientId: projects.clientId, clientName: clientAccounts.name,
    ownerId: projects.ownerId,
  }).from(projects)
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
    .where(and(
      projectVisible(actor),
      f.status?.length ? inArray(projects.status, f.status) : undefined,
      f.areaId ? eq(projects.areaId, f.areaId) : undefined,
      f.clientId ? eq(projects.clientId, f.clientId) : undefined,
      f.q ? ilike(projects.name, `%${f.q}%`) : undefined,
    ))
    .orderBy(asc(projects.name))
  const b = await budgets(db, rows.map(r => r.id))
  return rows.map(r => ({ ...r, budget: budgetView(actor, b.get(r.id)?.current) }))
}

export async function getProject(actor: Actor, id: string) {
  const db = getDb()
  const p = await requireVisibleProject(actor, id)
  const [[area], [client], [entity], ms, members, refs, revs] = await Promise.all([
    db.select({ id: workAreas.id, name: workAreas.name, kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, p.areaId)),
    p.clientId ? db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, p.clientId)) : Promise.resolve([]),
    p.legalEntityId ? db.select({ id: legalEntities.id, name: legalEntities.name }).from(legalEntities).where(eq(legalEntities.id, p.legalEntityId)) : Promise.resolve([]),
    db.select().from(milestones).where(eq(milestones.projectId, id)).orderBy(asc(milestones.position), asc(milestones.dueDate)),
    db.select({ userId: user.id, name: user.name }).from(projectMembers).innerJoin(user, eq(user.id, projectMembers.userId)).where(eq(projectMembers.projectId, id)),
    db.select().from(externalRefs).where(and(eq(externalRefs.resourceType, 'project'), eq(externalRefs.resourceId, id))),
    budgets(db, [id]),
  ])
  const b = revs.get(id)
  return {
    ...p, area: area!, client: client ?? null, legalEntity: entity ?? null, milestones: ms, members, externalRefs: refs,
    budget: { initial: budgetView(actor, b?.initial), current: budgetView(actor, b?.current) },
  }
}

export interface ProjectInput {
  areaId: string
  clientId?: string | null
  legalEntityId?: string | null
  name: string
  description?: string | null
  status?: Status
  ownerId?: string
  startDate?: string | null
  dueDate?: string | null
  currency?: string
  estimatedRemainingMinutes?: number | null
  agreedAmount?: string | null
  budgetMinutes?: number | null
}

async function assertAreaUsable(actor: Actor, db: DbOrTx, areaId: string) {
  const [a] = await db.select({ id: workAreas.id, archivedAt: workAreas.archivedAt }).from(workAreas)
    .where(and(eq(workAreas.id, areaId), sql`${workAreas.id} in (${visibleAreaIds(actor)})`))
  if (!a) fail(400, 'invalid_area')
  if (a!.archivedAt) fail(400, 'area_archived')
}

export async function createProject(actor: Actor, input: ProjectInput) {
  if (input.agreedAmount != null && !actor.canViewFinance) fail(403, 'finance_forbidden')
  const settings = await getSettings()
  return getDb().transaction(async (tx) => {
    await assertAreaUsable(actor, tx, input.areaId)
    const ownerId = input.ownerId ?? actor.userId
    await requireInternalUser(tx, ownerId, { personOnly: true })
    try {
      const [p] = await tx.insert(projects).values({
        areaId: input.areaId, clientId: input.clientId ?? null, legalEntityId: input.legalEntityId ?? null,
        name: input.name, description: input.description ?? null, status: input.status ?? 'active', ownerId,
        startDate: input.startDate ?? null, dueDate: input.dueDate ?? null, currency: input.currency ?? settings.currency,
        estimatedRemainingMinutes: input.estimatedRemainingMinutes ?? null,
      }).returning()
      // Revision 1 is the initial budget. Unknown stays NULL, never 0.
      await tx.insert(budgetRevisions).values({
        projectId: p!.id, revision: 1, agreedAmount: input.agreedAmount ?? null, budgetMinutes: input.budgetMinutes ?? null,
        effectiveDate: input.startDate ?? civilDate(settings.timezone), reason: 'initial', createdBy: actor.userId,
      })
      await audit(tx, actor, 'project.create', 'project', p!.id)
      return p!
    }
    catch (err) {
      if (pgCode(err) === '23503') fail(400, 'invalid_relation')
      throw err
    }
  })
}

export type ProjectPatch = Partial<Omit<ProjectInput, 'agreedAmount' | 'budgetMinutes'>>

/** Optimistic concurrency: a stale `version` gets 409 instead of overwriting newer data. */
export async function updateProject(actor: Actor, id: string, version: number, patch: ProjectPatch) {
  return getDb().transaction(async (tx) => {
    const current = await requireVisibleProject(actor, id, tx)
    if (patch.currency && patch.currency !== current.currency) {
      // Amounts are stored in the project currency: relabelling them would silently change their value.
      if (!actor.canViewFinance) fail(403, 'finance_forbidden')
      const [priced] = await tx.select({ id: budgetRevisions.id }).from(budgetRevisions)
        .where(and(eq(budgetRevisions.projectId, id), sql`${budgetRevisions.agreedAmount} is not null`)).limit(1)
      if (priced) fail(409, 'currency_locked')
    }
    if (patch.areaId && patch.areaId !== current.areaId) {
      await assertAreaUsable(actor, tx, patch.areaId)
      const [target] = await tx.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, patch.areaId))
      // A project moved into a personal area keeps no participants.
      if (target!.kind === 'personal') await tx.delete(projectMembers).where(eq(projectMembers.projectId, id))
    }
    if (patch.ownerId) await requireInternalUser(tx, patch.ownerId, { personOnly: true })
    try {
      const [p] = await tx.update(projects).set({ ...patch, version: sql`${projects.version} + 1`, updatedAt: new Date() })
        .where(and(eq(projects.id, id), eq(projects.version, version))).returning()
      if (!p) fail(409, 'stale', { current })
      return p!
    }
    catch (err) {
      if (pgCode(err) === '23503') fail(400, 'invalid_relation')
      throw err
    }
  })
}

/** v0.1.0: the initial budget can be corrected while it is the only revision. Audited; revisions UI arrives in v0.2.0. */
export async function setInitialBudget(actor: Actor, id: string, version: number, input: { agreedAmount?: string | null, budgetMinutes?: number | null }) {
  if (input.agreedAmount !== undefined && !actor.canViewFinance) fail(403, 'finance_forbidden')
  return getDb().transaction(async (tx) => {
    await requireVisibleProject(actor, id, tx)
    // Same optimistic version as the project: a stale tab gets 409 instead of restoring old budget values.
    const [bumped] = await tx.update(projects).set({ version: sql`${projects.version} + 1`, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.version, version))).returning({ id: projects.id })
    if (!bumped) fail(409, 'stale')
    const revs = await tx.select().from(budgetRevisions).where(eq(budgetRevisions.projectId, id)).orderBy(desc(budgetRevisions.revision))
    if (revs.length !== 1) fail(409, 'budget_has_revisions')
    const before = revs[0]!
    await tx.update(budgetRevisions).set({ ...input, updatedAt: new Date() }).where(eq(budgetRevisions.id, before.id))
    await audit(tx, actor, 'budget.update', 'project', id, {
      budgetMinutes: [before.budgetMinutes, input.budgetMinutes ?? before.budgetMinutes],
      agreedAmountChanged: input.agreedAmount !== undefined,
    })
  })
}

export async function setProjectMember(actor: Actor, projectId: string, userId: string, member: boolean) {
  const db = getDb()
  const p = await requireVisibleProject(actor, projectId)
  const [area] = await db.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, p.areaId))
  if (area!.kind === 'personal') fail(400, 'personal_area_private')
  if (member) {
    await requireInternalUser(db, userId)
    await db.insert(projectMembers).values({ projectId, userId }).onConflictDoNothing()
  }
  else {
    await db.delete(projectMembers).where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
  }
  await audit(db, actor, member ? 'project.member_add' : 'project.member_remove', 'project', projectId, { userId })
}

export interface MilestoneInput { title: string, dueDate?: string | null, status?: 'open' | 'done', position?: number }

export async function saveMilestone(actor: Actor, projectId: string, input: MilestoneInput, id?: string) {
  await requireVisibleProject(actor, projectId)
  const db = getDb()
  if (!id) return (await db.insert(milestones).values({ ...input, projectId }).returning())[0]!
  const [m] = await db.update(milestones).set({ ...input, updatedAt: new Date() })
    .where(and(eq(milestones.id, id), eq(milestones.projectId, projectId))).returning()
  return m ?? notFound()
}

export async function deleteMilestone(actor: Actor, projectId: string, id: string) {
  await requireVisibleProject(actor, projectId)
  await getDb().delete(milestones).where(and(eq(milestones.id, id), eq(milestones.projectId, projectId)))
}

export interface ExternalRefInput { provider: 'notion' | 'akaunting' | 'other', label?: string | null, url: string }

/** Links to external docs (Notion page, Akaunting quote). Only http(s) URLs. */
export async function addExternalRef(actor: Actor, resourceType: 'project' | 'client', resourceId: string, input: ExternalRefInput) {
  if (resourceType === 'project') await requireVisibleProject(actor, resourceId)
  else {
    const [c] = await getDb().select({ id: clientAccounts.id }).from(clientAccounts).where(eq(clientAccounts.id, resourceId))
    if (!c) notFound()
  }
  if (!/^https?:\/\//i.test(input.url)) fail(400, 'invalid_url')
  return (await getDb().insert(externalRefs).values({ ...input, resourceType, resourceId }).returning())[0]!
}

export async function removeExternalRef(actor: Actor, id: string) {
  const db = getDb()
  const [r] = await db.select().from(externalRefs).where(eq(externalRefs.id, id))
  if (!r) notFound()
  if (r!.resourceType === 'project') await requireVisibleProject(actor, r!.resourceId)
  await db.delete(externalRefs).where(eq(externalRefs.id, id))
}
