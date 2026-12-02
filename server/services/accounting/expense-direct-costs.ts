// An expense charged to a project is that project's direct cost (accounting-expenses OR-5, accounting 11). A recorded,
// active and complete expense with a project has exactly one live `direct_costs` row (`expense_id`): its cost (base +
// non-deductible tax) in the company's currency, on the document date, rebillable or not, described «category ·
// supplier or concept». Anything else has none. The expenses service calls `syncExpenseDirectCost` inside the same
// transaction as every write (create, edit, archive, restore; confirm in OR-6), with the expense row already held, so
// two writers never leave two live rows (the partial unique index is the net). A row whose figures change (amount,
// currency, date, project, rebillable, live or retired) takes the month locks of its old and new (project, date)
// together, in the global order of `month-lock.ts` (409 period_locked); its text alone follows without them.
// The accounting flag authorises it: the project's finance permission does not apply (spec, «Projecte i cost directe»);
// the project side cannot edit or withdraw such a cost (409 managed_by_expense, `rates.ts`). Areas still count
// (AGENTS.md): a project of a members-only company area is offered and accepted only to whoever sees it (a member, or
// a participant of the project), and its name is hidden from the rest; personal areas, never.
import { and, asc, eq, ilike, isNull, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { clientAccounts, directCosts, expenseCategories, expenses, legalEntities, projects, suppliers, workAreas } from '../../database/schema'
import type { Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { audit } from '../audit'
import { fail } from '../errors'
import { assertProjectsOpen } from '../month-lock'
import { id } from '../../utils/schemas'
import { requireAccounting } from './access'

type Expense = typeof expenses.$inferSelect

/**
 * A project an expense may be charged to: one of a company area that `actor` sees (open to everyone, or of an area they
 * are a member of, or a project they take part in; never a personal one: 400 invalid_project, the same answer as one
 * that does not exist) in the company's currency (409 currency_mismatch: no conversion of direct costs). Its status
 * does not matter, as for a cost added from the project (`addDirectCost`). `actor: null` skips who sees it: keeping a
 * cost in step with a project the expense already had (confirm, restore, a rate that completes it) or copying a
 * recurring expense's template, whose project was checked when someone set it.
 */
export async function checkExpenseProject(db: DbOrTx, actor: Actor | null, projectId: string, companyCurrency: string) {
  // The project row `FOR SHARE` until the write ends: a move into a personal area (which takes it `FOR UPDATE` and
  // refuses a project with expenses, `project-move.ts`) waits for this write and sees it, or this one sees the move.
  const [p] = await db.select({ currency: projects.currency, kind: workAreas.kind, visible: actor ? sql<boolean>`${projectVisible(actor)}` : sql<boolean>`true` })
    .from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(eq(projects.id, projectId)).for('share', { of: projects })
  if (!p || p.kind !== 'business' || !p.visible) fail(400, 'invalid_project')
  if (p!.currency !== companyCurrency) fail(409, 'currency_mismatch', { projectCurrency: p!.currency, companyCurrency })
}

/** The project's name for `actor`, or null when they do not see it (a members-only area they are not in). */
export const projectNameFor = (actor: Actor) => sql<string | null>`case when ${projectVisible(actor)} then ${projects.name} end`

/** Whether the joined project is in a company area: one in a personal area is never named, not even by its id. */
export const projectInCompany = sql<boolean>`coalesce((select ${workAreas.kind} = 'business' from ${workAreas} where ${workAreas.id} = ${projects.areaId}), false)`

/**
 * The project of an expense (or recurring expense) as `actor` reads it: `{ id, name }`; `name: null` for a members-only
 * company area they are not in; null, without the id, for a project that has since gone to a personal area (its
 * existence is the owner's alone, AGENTS.md; the move refuses a project with expenses, so only archived ones can).
 */
export const expenseProjectView = (projectId: string | null, name: string | null, inCompany: boolean | null) =>
  projectId && inCompany ? { id: projectId, name } : null

const MAX_DESCRIPTION = 300

/** What the live row should be, or null when the expense has none. */
async function wantedOf(tx: DbOrTx, e: Expense) {
  if (e.status !== 'recorded' || e.archivedAt || e.cost === null || !e.projectId) return null
  const [entity] = await tx.select({ currency: legalEntities.currency }).from(legalEntities).where(eq(legalEntities.id, e.legalEntityId))
  const [category] = await tx.select({ name: expenseCategories.name }).from(expenseCategories).where(eq(expenseCategories.id, e.categoryId))
  const [supplier] = e.supplierId ? await tx.select({ name: suppliers.name }).from(suppliers).where(eq(suppliers.id, e.supplierId)) : []
  const what = supplier?.name ?? e.description
  return {
    projectId: e.projectId, amount: e.cost, currency: entity!.currency, incurredOn: e.issueDate, rebillable: e.rebillable,
    description: (what ? `${category!.name} · ${what}` : category!.name).slice(0, MAX_DESCRIPTION),
  }
}

/**
 * Bring the expense's direct cost in line with the expense (already written in `tx`, its row held). Returns the row
 * with `direct_cost_id` pointing at the live cost (or null).
 */
export async function syncExpenseDirectCost(tx: Tx, actor: Actor, e: Expense): Promise<Expense> {
  const [live] = await tx.select().from(directCosts).where(and(eq(directCosts.expenseId, e.id), isNull(directCosts.deletedAt)))
  const wanted = await wantedOf(tx, e)
  let liveId: string | null = live?.id ?? null
  const same = live && wanted && live.projectId === wanted.projectId && live.amount === wanted.amount && live.currency === wanted.currency
    && live.incurredOn === wanted.incurredOn && live.rebillable === wanted.rebillable
  // The text («category · supplier») is a label, like a project's name: it follows a renamed supplier or category without
  // the month lock. A closed month keeps the text it froze in its own lines (`month_close_lines`).
  if (same && live.description !== wanted.description) {
    await tx.update(directCosts).set({ description: wanted.description, updatedAt: new Date() }).where(eq(directCosts.id, live.id))
  }
  if ((live || wanted) && !same) {
    if (wanted && live?.projectId !== wanted.projectId) await checkExpenseProject(tx, null, wanted.projectId, wanted.currency)
    await assertProjectsOpen(tx, [
      ...(live ? [{ projectId: live.projectId, date: live.incurredOn }] : []),
      ...(wanted ? [{ projectId: wanted.projectId, date: wanted.incurredOn }] : []),
    ])
    const now = new Date()
    if (live && wanted && live.projectId === wanted.projectId) {
      await tx.update(directCosts).set({ ...wanted, updatedAt: now }).where(eq(directCosts.id, live.id))
      await audit(tx, actor, 'expense.direct_cost', 'expense', e.id, { action: 'update', directCostId: live.id, projectId: live.projectId })
    }
    else {
      if (live) {
        await tx.update(directCosts).set({ deletedAt: now, deletedBy: actor.userId, updatedAt: now }).where(eq(directCosts.id, live.id))
        await audit(tx, actor, 'expense.direct_cost', 'expense', e.id, { action: 'retire', directCostId: live.id, projectId: live.projectId })
        liveId = null
      }
      if (wanted) {
        const [row] = await tx.insert(directCosts).values({ ...wanted, expenseId: e.id, createdBy: actor.userId }).returning({ id: directCosts.id })
        await audit(tx, actor, 'expense.direct_cost', 'expense', e.id, { action: 'create', directCostId: row!.id, projectId: wanted.projectId })
        liveId = row!.id
      }
    }
  }
  if (liveId === e.directCostId) return e
  const [row] = await tx.update(expenses).set({ directCostId: liveId }).where(eq(expenses.id, e.id)).returning()
  return row!
}

// ---- the project picker of the accounting module

export const AccountingProjectsQuery = z.object({
  q: z.string().max(100).optional().meta({ description: 'Searches the project and client names' }),
  clientId: id.optional().meta({ description: 'Only this client\'s projects' }),
  includeArchived: z.enum(['true', 'false']).optional().transform(v => v === 'true').meta({ description: 'true: archived projects too (left out by default)' }),
  limit: z.coerce.number().int().min(1).max(500).optional().meta({ description: '1–500 (default 50)' }),
})

/**
 * GET /accounting/projects: the projects an expense can be charged to, as a projection (id, name, client, currency,
 * status) for whoever has the accounting flag. Never content, budget, hours or costs; projects of personal areas never
 * appear, and those of a members-only company area only to whoever sees them (`checkExpenseProject`).
 */
export async function listAccountingProjects(actor: Actor, f: Partial<z.output<typeof AccountingProjectsQuery>> = {}) {
  requireAccounting(actor)
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  const rows = await getDb().select({
    id: projects.id, name: projects.name, clientId: projects.clientId, clientName: clientAccounts.name, currency: projects.currency, status: projects.status,
  }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
    .where(and(
      eq(workAreas.kind, 'business'),
      projectVisible(actor),
      f.includeArchived ? undefined : ne(projects.status, 'archived'),
      f.clientId ? eq(projects.clientId, f.clientId) : undefined,
      q ? sql`(${ilike(projects.name, `%${q}%`)} or ${ilike(clientAccounts.name, `%${q}%`)})` : undefined,
    ))
    .orderBy(asc(projects.name), asc(projects.id)).limit(f.limit ?? 50)
  return rows.map(r => ({ id: r.id, name: r.name, client: r.clientId ? { id: r.clientId, name: r.clientName! } : null, currency: r.currency, status: r.status }))
}
