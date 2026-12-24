import { and, asc, eq, ilike, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import {
  budgetRevisions, clientAccounts, directCosts, externalRefs, legalEntities, milestones, projectHealth, projectHourlyRates, projectMembers, projects, tasks, timeEntries, user, workAreas,
} from '../database/schema'
import type { CONTRACT_TYPES, PROJECT_STATUSES } from '../database/schema/work'
import type { HealthLevel, HealthSignal } from '../database/schema/health'
import { levelOf, PORTFOLIO_ORDER } from './health/evaluate'
import { queuePublishForProject } from './calendar-sync/publish'
import { requireInternalUser, type Actor } from './access/actor'
import { projectVisible, visibleAreaIds } from './access/scope'
import { audit } from './audit'
import { fail, notFound, pgCode } from './errors'
import { renderDescription, type DescriptionFormat } from './markdown'
import { getSettings } from './settings'
import { assertGroupChange } from './month-lock'
import { hasClientHistory } from './portal/client-history'
import { inheritedPrice } from './prices'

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

/** `name` (by default), `due` (due date, none last; then name) or `health` (worst first, as the portfolio; then due date and name). */
export const PROJECT_SORTS = ['name', 'due', 'health'] as const
export interface ProjectFilter { status?: Status[], areaId?: string, clientId?: string, q?: string, sort?: typeof PROJECT_SORTS[number] }

/**
 * The visible projects with what they need at a glance. `health`: `stored` gives the team's last reading (no economics,
 * at most an hour old; cheap, for exports and the assistant); `reader` gives the reader's reading evaluated now, the
 * same one as the portfolio (GET /projects uses it: a person never sees two diagnoses of one project).
 */
export async function listProjects(actor: Actor, f: ProjectFilter = {}, opts: { health?: 'stored' | 'reader' } = {}) {
  const db = getDb()
  const rows = await db.select({
    id: projects.id, name: projects.name, status: projects.status, dueDate: projects.dueDate, currency: projects.currency,
    areaId: projects.areaId, areaName: workAreas.name, areaKind: workAreas.kind, clientId: projects.clientId, clientName: clientAccounts.name,
    ownerId: projects.ownerId, ownerName: user.name, storedHealth: projectHealth.level,
  }).from(projects)
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .innerJoin(user, eq(user.id, projects.ownerId))
    .leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
    .leftJoin(projectHealth, eq(projectHealth.projectId, projects.id))
    .where(and(
      projectVisible(actor),
      f.status?.length ? inArray(projects.status, f.status) : undefined,
      f.areaId ? eq(projects.areaId, f.areaId) : undefined,
      f.clientId ? eq(projects.clientId, f.clientId) : undefined,
      f.q ? ilike(projects.name, `%${f.q}%`) : undefined,
    ))
    .orderBy(...(f.sort === 'due' || f.sort === 'health' ? [sql`${projects.dueDate} asc nulls last`] : []), asc(projects.name), asc(projects.id))
  const ids = rows.map(r => r.id)
  const [b, track, live] = await Promise.all([budgets(db, ids), tracking(db, ids), opts.health === 'reader' ? readerHealth(actor, rows) : null])
  const list = rows.map(({ storedHealth, ...r }) => {
    const current = b.get(r.id)?.current
    const t = track.get(r.id) ?? { closedSeconds: 0, openTasks: 0, blockedTasks: 0 }
    const budgetMinutes = current?.budgetMinutes ?? null
    return {
      ...r, budget: budgetView(actor, current),
      // Same numbers as GET /projects/{id}/summary, for the whole list at once: unknown budget → no consumption, never 0.
      tracking: { ...t, consumption: budgetMinutes && budgetMinutes > 0 ? t.closedSeconds / (budgetMinutes * 60) : null },
      // Completed and archived projects have no health, whatever was stored before.
      healthLevel: r.status === 'completed' || r.status === 'archived' ? null : live ? live.get(r.id)?.level ?? null : storedHealth ?? null,
    }
  })
  // Rows come by due date and name: a stable sort by level keeps that order within each level.
  if (f.sort === 'health') list.sort((a, b) => healthRank(a.healthLevel) - healthRank(b.healthLevel))
  return list
}

/**
 * The reader's level of each project, evaluated now (as GET /projects/health), and its main reason: the first signal
 * that counts, a serious one (off track) before the others — the first reason of its portfolio row.
 */
async function readerHealth(actor: Actor, rows: { id: string, name: string, ownerId: string, status: Status }[]) {
  const { mainSignal, readerReadings } = await import('./health/portfolio')
  // Only active projects are judged by their signals: a draft or a paused one is not evaluable whatever they say.
  const active = rows.filter(r => r.status === 'active')
  const views = await readerReadings(actor, active)
  const map = new Map<string, { level: HealthLevel | null, signal: HealthSignal | null }>(views.map(v => [v.projectId, { level: v.level, signal: mainSignal(v.signals)?.code ?? null }]))
  for (const r of rows) if (r.status !== 'active') map.set(r.id, { level: levelOf(r.status, []), signal: null })
  return map
}
/** The portfolio's order, and projects without a health (completed, archived) last. */
const healthRank = (l: HealthLevel | null) => (l ? PORTFOLIO_ORDER[l] : 4)

/** Closed hours and open/blocked tasks per project, in two grouped queries (the list never asks one project at a time). */
async function tracking(db: DbOrTx, projectIds: string[]) {
  const map = new Map<string, { closedSeconds: number, openTasks: number, blockedTasks: number }>()
  if (!projectIds.length) return map
  const [hours, work] = await Promise.all([
    db.select({ projectId: tasks.projectId, s: sql<number>`coalesce(sum(${timeEntries.durationSeconds}), 0)::int` }).from(timeEntries)
      .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(and(inArray(tasks.projectId, projectIds), isNotNull(timeEntries.endedAt))).groupBy(tasks.projectId),
    db.select({
      projectId: tasks.projectId,
      open: sql<number>`count(*) filter (where ${tasks.status} not in ('done', 'cancelled'))::int`,
      blocked: sql<number>`count(*) filter (where ${tasks.status} = 'blocked')::int`,
    }).from(tasks).where(inArray(tasks.projectId, projectIds)).groupBy(tasks.projectId),
  ])
  for (const id of projectIds) map.set(id, { closedSeconds: 0, openTasks: 0, blockedTasks: 0 })
  for (const h of hours) map.get(h.projectId)!.closedSeconds = h.s
  for (const w of work) Object.assign(map.get(w.projectId)!, { openTasks: w.open, blockedTasks: w.blocked })
  return map
}

/**
 * A project the actor sees. `health` (GET /projects/{id}): also the reader's health level and main reason, evaluated now
 * exactly as on the projects list and the portfolio (cost signals only with finance), so opening a project never shows
 * another diagnosis than the list did.
 */
export async function getProject(actor: Actor, id: string, opts: { health?: boolean } = {}) {
  const db = getDb()
  const p = await requireVisibleProject(actor, id)
  const [[area], [client], [entity], ms, members, refs, revs, health] = await Promise.all([
    db.select({ id: workAreas.id, name: workAreas.name, kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, p.areaId)),
    p.clientId ? db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, p.clientId)) : Promise.resolve([]),
    p.legalEntityId ? db.select({ id: legalEntities.id, name: legalEntities.name }).from(legalEntities).where(eq(legalEntities.id, p.legalEntityId)) : Promise.resolve([]),
    db.select().from(milestones).where(eq(milestones.projectId, id)).orderBy(asc(milestones.position), asc(milestones.dueDate)),
    db.select({ userId: user.id, name: user.name }).from(projectMembers).innerJoin(user, eq(user.id, projectMembers.userId)).where(eq(projectMembers.projectId, id)),
    db.select().from(externalRefs).where(and(eq(externalRefs.resourceType, 'project'), eq(externalRefs.resourceId, id))),
    budgets(db, [id]),
    opts.health ? readerHealth(actor, [p]).then(m => m.get(id) ?? { level: null, signal: null }) : null,
  ])
  const b = revs.get(id)
  const clientFixed = await hasClientHistory(db, id)
  const [publisher] = p.publishedBy ? await db.select({ name: user.name }).from(user).where(eq(user.id, p.publishedBy)) : []
  return {
    ...p, descriptionHtml: renderDescription(p.description, p.descriptionFormat), ...(await (await import('./description-suggestions')).descriptionActivity(db, 'project', id)), area: area!,
    portal: {
      enabled: p.portalEnabled, clientObjective: p.clientObjective, clientStatus: p.clientStatus,
      published: p.publishedAt ? { objective: p.publishedObjective, status: p.publishedStatus, at: p.publishedAt, byName: publisher?.name ?? null } : null,
    }, client: client ?? null, clientFixed, legalEntity: entity ?? null, milestones: ms, members, externalRefs: refs,
    budget: { initial: budgetView(actor, b?.initial), current: budgetView(actor, b?.current) },
    // Completed and archived projects have no health (as on the list).
    ...(health ? { healthLevel: health.level, healthSignal: health.level ? health.signal : null } : {}),
  }
}

export interface ProjectInput {
  areaId: string
  clientId?: string | null
  legalEntityId?: string | null
  name: string
  description?: string | null
  /** Internal only: `plain` when the text comes from a field that keeps line breaks (block-editor 02). */
  descriptionFormat?: DescriptionFormat
  status?: Status
  ownerId?: string
  startDate?: string | null
  dueDate?: string | null
  currency?: string
  estimatedRemainingMinutes?: number | null
  contractType?: typeof CONTRACT_TYPES[number]
  billingIncrementMinutes?: number
  agreedAmount?: string | null
  budgetMinutes?: number | null
  /**
   * Hourly price of an hourly project or an hour bank (visual-redesign OR-1). Omitted = inherited from the client or
   * the company (if any, in the installation currency); `null` = none.
   */
  hourlyAmount?: string | null
}

async function assertAreaUsable(actor: Actor, db: DbOrTx, areaId: string) {
  const [a] = await db.select({ id: workAreas.id, archivedAt: workAreas.archivedAt }).from(workAreas)
    .where(and(eq(workAreas.id, areaId), sql`${workAreas.id} in (${visibleAreaIds(actor)})`))
  if (!a) fail(400, 'invalid_area')
  if (a!.archivedAt) fail(400, 'area_archived')
}

export async function createProject(actor: Actor, input: ProjectInput) {
  return getDb().transaction(tx => insertProject(tx, actor, input))
}

/** Create a project inside the caller's transaction (e.g. winning a planned project, clients-pipeline 05). */
export async function insertProject(tx: DbOrTx, actor: Actor, input: ProjectInput) {
  if ((input.agreedAmount != null || input.hourlyAmount != null) && !actor.canViewFinance) fail(403, 'finance_forbidden')
  const settings = await getSettings()
  {
    await assertAreaUsable(actor, tx, input.areaId)
    const ownerId = input.ownerId ?? actor.userId
    await requireInternalUser(tx, ownerId, { personOnly: true })
    try {
      const [p] = await tx.insert(projects).values({
        areaId: input.areaId, clientId: input.clientId ?? null, legalEntityId: input.legalEntityId ?? null,
        name: input.name, description: input.description ?? null, descriptionFormat: input.descriptionFormat ?? 'markdown', status: input.status ?? 'active', ownerId,
        startDate: input.startDate ?? null, dueDate: input.dueDate ?? null, currency: input.currency ?? settings.currency,
        estimatedRemainingMinutes: input.estimatedRemainingMinutes ?? null,
        contractType: input.contractType ?? 'fixed_price', billingIncrementMinutes: input.billingIncrementMinutes ?? 1,
      }).returning()
      // Revision 1 is the initial budget. Unknown stays NULL, never 0.
      const [initial] = await tx.insert(budgetRevisions).values({
        projectId: p!.id, revision: 1, agreedAmount: input.agreedAmount ?? null, budgetMinutes: input.budgetMinutes ?? null,
        effectiveDate: input.startDate ?? civilDate(settings.timezone), reason: 'initial', createdBy: actor.userId,
      }).returning({ id: budgetRevisions.id })
      // Its hourly price: the one given, or the client's / company's of today, taken once (never followed afterwards).
      // A given price is kept as it was always kept (a template's, even on a fixed-price project); inheriting is for
      // hourly projects and hour banks only.
      if (input.hourlyAmount != null || (input.hourlyAmount === undefined && p!.contractType !== 'fixed_price')) {
        const today = civilDate(settings.timezone)
        const price = input.hourlyAmount != null ? { hourlyAmount: input.hourlyAmount, source: null }
          : await inheritedPrice(tx, p!.clientId, today, p!.currency)
        if (price) {
          await tx.insert(projectHourlyRates).values({
            projectId: p!.id, hourlyAmount: price.hourlyAmount, validFrom: input.startDate ?? today, inheritedFrom: price.source, createdBy: actor.userId,
          })
          // Per hores, the initial revision keeps the price it was made with (a same-day change never rewrites it).
          if (p!.contractType === 'hourly') await tx.update(budgetRevisions).set({ hourlyAmount: price.hourlyAmount }).where(eq(budgetRevisions.id, initial!.id))
        }
      }
      await audit(tx, actor, 'project.create', 'project', p!.id)
      return p!
    }
    catch (err) {
      if (pgCode(err) === '23503') fail(400, 'invalid_relation')
      throw err
    }
  }
}

export type ProjectPatch = Partial<Omit<ProjectInput, 'agreedAmount' | 'budgetMinutes' | 'contractType' | 'billingIncrementMinutes' | 'hourlyAmount'>>

/** Optimistic concurrency: a stale `version` gets 409 instead of overwriting newer data. */
export async function updateProject(actor: Actor, id: string, version: number, patch: ProjectPatch) {
  return getDb().transaction(async (tx) => {
    const current = await requireVisibleProject(actor, id, tx)
    if (patch.currency && patch.currency !== current.currency) {
      // Amounts are stored in the project currency: relabelling them would silently change their value.
      if (!actor.canViewFinance) fail(403, 'finance_forbidden')
      const [priced] = await tx.select({ id: budgetRevisions.id }).from(budgetRevisions)
        .where(and(eq(budgetRevisions.projectId, id), sql`${budgetRevisions.agreedAmount} is not null`)).limit(1)
      const [costed] = await tx.select({ id: directCosts.id }).from(directCosts)
        .where(and(eq(directCosts.projectId, id), isNull(directCosts.deletedAt))).limit(1)
      const [hourly] = await tx.select({ id: projectHourlyRates.id }).from(projectHourlyRates).where(eq(projectHourlyRates.projectId, id)).limit(1)
      if (priced || costed || hourly) fail(409, 'currency_locked')
    }
    if (patch.clientId !== undefined && patch.clientId !== current.clientId) {
      // Locked first: whatever is putting the client's things on the project finishes, and is counted.
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).for('update')
      if (await hasClientHistory(tx, id)) fail(409, 'portal_in_use')
    }
    // Another client, issuing company or currency moves the project to another month-close group (month-close 03).
    const moved = (k: 'clientId' | 'legalEntityId' | 'currency') => patch[k] !== undefined && patch[k] !== current[k]
    if (moved('clientId') || moved('legalEntityId') || moved('currency')) {
      const next = { clientId: patch.clientId === undefined ? current.clientId : patch.clientId, legalEntityId: patch.legalEntityId === undefined ? current.legalEntityId : patch.legalEntityId, currency: patch.currency ?? current.currency }
      const [area] = await tx.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, current.areaId))
      await assertGroupChange(tx, id, next.clientId && area?.kind === 'business' ? { clientId: next.clientId, legalEntityId: next.legalEntityId ?? null, currency: next.currency } : null)
    }
    // A new area is a move (project-area): the same rules, blocks and clean-up as `POST /projects/{id}/move`; a stale
    // version below rolls it all back.
    if (patch.areaId && patch.areaId !== current.areaId) {
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).for('update')
      await (await import('./project-move')).applyMove(tx, actor, current, patch.areaId)
    }
    if (patch.ownerId) await requireInternalUser(tx, patch.ownerId, { personOnly: true })
    try {
      const [p] = await tx.update(projects).set({ ...patch, ...(patch.description !== undefined ? { descriptionFormat: 'markdown' as const } : {}), version: sql`${projects.version} + 1`, updatedAt: new Date() })
        .where(and(eq(projects.id, id), eq(projects.version, version))).returning()
      if (!p) fail(409, 'stale', { current })
      // A company goal never counts tasks of an area not visible to everyone (quick-list-goals 04).
      if (patch.areaId && patch.areaId !== current.areaId) await (await import('./goals/goals')).unlinkHiddenTasks(tx, actor, { projectId: id })
      // Published blocks carry the project name (calendari-real 02).
      if (patch.name && patch.name !== current.name) await queuePublishForProject(tx, id)
      return p!
    }
    catch (err) {
      if (pgCode(err) === '23503') fail(400, 'invalid_relation')
      throw err
    }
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
