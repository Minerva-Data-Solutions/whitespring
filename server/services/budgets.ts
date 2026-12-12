// Budget revisions (v0.3.0, P9). Revision 1 is the initial budget and is never edited once a revision exists; every
// later change appends a row with a reason. Agreed amounts and reasons are financial context: finance permission only.
import { and, asc, desc, eq, gte, isNull, lte, or, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { budgetRevisions, projectHourlyRates, projects, user } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { fail } from './errors'
import { onceByKey } from './idempotency'
import { civilDate, requireVisibleProject } from './projects'
import { getSettings } from './settings'

export interface BudgetRevisionInput {
  /** Project version the client last saw: a stale tab or agent gets 409 `stale`. */
  version: number
  /** Net agreed amount (decimal string). Omitted = keep the current one; `null` = unknown. */
  agreedAmount?: string | null
  /** Omitted = keep the current one; `null` = no hours budget. */
  budgetMinutes?: number | null
  /** Civil date the revision applies from. Defaults to today in the installation time zone. */
  effectiveDate?: string
  reason: string
}

export async function reviseBudget(actor: Actor, projectId: string, input: BudgetRevisionInput, key?: string) {
  if (!actor.canViewFinance) fail(403, 'finance_forbidden')
  const reason = input.reason.trim()
  if (!reason) fail(400, 'reason_required')
  const settings = await getSettings()
  return onceByKey(actor.userId, key, `budget.revise:${projectId}`, async (tx) => {
    await requireVisibleProject(actor, projectId, tx)
    // Same optimistic version as the project, so a revision never races a project edit or another revision.
    const [bumped] = await tx.update(projects).set({ version: sql`${projects.version} + 1`, updatedAt: new Date() })
      .where(and(eq(projects.id, projectId), eq(projects.version, input.version))).returning({ id: projects.id, contractType: projects.contractType })
    if (!bumped) fail(409, 'stale')
    const [current] = await tx.select().from(budgetRevisions).where(eq(budgetRevisions.projectId, projectId))
      .orderBy(desc(budgetRevisions.revision)).limit(1)
    const effectiveDate = input.effectiveDate ?? civilDate(settings.timezone)
    // Per hores the revision keeps the price in force on its date (visual-redesign 03), as «Canvia el pressupost» does.
    const [rate] = bumped.contractType === 'hourly'
      ? await tx.select({ hourlyAmount: projectHourlyRates.hourlyAmount }).from(projectHourlyRates)
        .where(and(eq(projectHourlyRates.projectId, projectId), lte(projectHourlyRates.validFrom, effectiveDate),
          or(isNull(projectHourlyRates.validTo), gte(projectHourlyRates.validTo, effectiveDate))))
      : []
    const [row] = await tx.insert(budgetRevisions).values({
      projectId,
      revision: (current?.revision ?? 0) + 1,
      hourlyAmount: rate?.hourlyAmount ?? null,
      agreedAmount: input.agreedAmount === undefined ? current?.agreedAmount ?? null : input.agreedAmount,
      budgetMinutes: input.budgetMinutes === undefined ? current?.budgetMinutes ?? null : input.budgetMinutes,
      effectiveDate,
      reason,
      createdBy: actor.userId,
    }).returning()
    await audit(tx, actor, 'budget.revise', 'project', projectId, {
      revision: row!.revision,
      budgetMinutes: [current?.budgetMinutes ?? null, row!.budgetMinutes],
      agreedAmountChanged: (current?.agreedAmount ?? null) !== row!.agreedAmount,
    })
    return { id: row!.id, revision: row!.revision, effectiveDate: row!.effectiveDate }
  })
}

/** Revision history of a visible project, oldest first. Amounts and reasons only with the finance permission. */
export async function listBudgetRevisions(actor: Actor, projectId: string) {
  await requireVisibleProject(actor, projectId)
  const rows = await getDb().select({
    id: budgetRevisions.id, revision: budgetRevisions.revision, agreedAmount: budgetRevisions.agreedAmount,
    budgetMinutes: budgetRevisions.budgetMinutes, effectiveDate: budgetRevisions.effectiveDate, reason: budgetRevisions.reason,
    createdAt: budgetRevisions.createdAt, createdByName: user.name,
  }).from(budgetRevisions).innerJoin(user, eq(user.id, budgetRevisions.createdBy))
    .where(eq(budgetRevisions.projectId, projectId)).orderBy(asc(budgetRevisions.revision))
  if (actor.canViewFinance) return rows
  return rows.map(({ agreedAmount: _a, reason: _r, ...rest }) => rest)
}

/** The initial budget can be corrected while it is the only revision (audited). Later changes go through reviseBudget. */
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
