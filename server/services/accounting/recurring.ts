// Recurring expenses (accounting-expenses OR-6, accounting 11): subscriptions, rents and fees. A template (supplier,
// category, estimated tax lines, withholding, project) repeats every `every` months, quarters or years from `next_on`.
// From 08:00 local time the scheduler tells the accounting people `notice_days` before (once per renewal) and, on
// `next_on`, makes the `to_confirm` expense (no number, no direct cost, outside the totals) and moves `next_on` on:
// the anchor day is kept, so the 31st falls on the last day of shorter months and comes back to the 31st. One
// expense per renewal even with two scheduler runs at once (the row is taken `FOR UPDATE SKIP LOCKED` and
// `(recurring_expense_id, issue_date)` is unique). Anyone with the accounting flag, agents included, manages them
// directly (registering moves no money). Archived with `active = false`, never deleted.
// A renewal dated in a closed period (OR-7) is not made: the date moves on, the trail says so and the accounting people
// hear it (`expense_recurring_failed`), as when a template no longer resolves (that one is retried every run, but told
// and logged once per renewal).
import { and, asc, eq, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import {
  auditEvents, EXPENSE_DOCUMENT_KINDS, expenseCategories, expenses, legalEntities, projects, RECURRING_PERIOD_UNITS, recurringExpenses, suppliers, TAX_REGIMES,
  type RecurringLineTemplate, type RecurringPeriodUnit,
} from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { notify } from '../notifications'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dateOnly, id, money, optText } from '../../utils/schemas'
import { requireAccounting } from './access'
import { Currency, Percent, today } from './documents'
import { checkExpenseProject, projectNameFor } from './expense-direct-costs'
import { ExpenseInput, insertExpense, resolveExpenseTemplate } from './expenses'
import { closedUntilOf } from './expenses-period'
import { accountingPeople, morningOf } from './overdue-notices'
import { scaled, unscaled } from './totals'

// ---- inputs

export const RecurringLineInput = z.object({
  base: money.meta({ description: 'Estimated taxable base in the document currency (decimal string); the real one is set when confirming' }),
  regime: z.enum(TAX_REGIMES).default('normal').meta({ description: 'normal (default) · reverse_charge · exempt · not_subject' }),
  taxRateId: id.nullish().meta({ description: 'A tax rate of the company (GET /legal-entities/{id}/tax-rates)' }),
  percent: Percent.nullish().meta({ description: 'A free percentage instead of a company rate' }),
}).refine(l => !(l.taxRateId && l.percent), { message: 'a tax rate or a percentage, not both', path: ['percent'] })

const template = {
  supplierId: id.nullable().meta({ description: 'Supplier (GET /suppliers); null = none' }),
  categoryId: id.meta({ description: 'Expense category (GET /expense-categories); default the supplier\'s' }),
  description: optText(500).meta({ description: 'What it is, e.g. «Lloguer de l\'oficina»; also the title of its notices when there is no supplier' }),
  documentKind: z.enum(EXPENSE_DOCUMENT_KINDS).meta({ description: 'Document the supplier sends each time: full · simplified_qualified · simplified · ticket · none' }),
  currency: Currency.meta({ description: 'Currency of the documents; default the company\'s (in another one, each expense waits for its rate when confirmed)' }),
  lines: z.array(RecurringLineInput).min(1).max(20).meta({ description: 'Estimated tax lines (base, rate or percentage, regime): each expense starts with them' }),
  withholdingTypeId: id.nullable().meta({ description: 'Withholding type of the company; on a new one, default the supplier\'s if it is of this company; null = none' }),
}
const schedule = {
  periodUnit: z.enum(RECURRING_PERIOD_UNITS).meta({ description: 'month · quarter · year' }),
  every: z.number().int().min(1).max(24).meta({ description: 'Every N periods, 1–24 (default 1): «every 2 months» is `month` with 2' }),
  nextOn: dateOnly.meta({ description: 'Date of the next expense (its document date), today or later (400 next_on_past). Its day of the month is kept: the 31st falls on the last day of shorter months' }),
  noticeDays: z.number().int().min(0).max(30).meta({ description: 'Days before `nextOn` the accounting people are told, 0–30 (default 3; 0 = only when the expense is made)' }),
  projectId: id.nullable().meta({ description: 'Project its expenses are charged to (GET /accounting/projects), in the company\'s currency; null = none' }),
  rebillable: z.boolean().meta({ description: 'Its expenses are passed on to the client at cost (only with a project)' }),
}

export const RecurringExpenseInput = z.object({
  legalEntityId: id.optional().meta({ description: 'Company that receives the expenses; default the only active one' }),
  ...template,
  supplierId: template.supplierId.optional(), categoryId: template.categoryId.optional(), currency: template.currency.optional(),
  withholdingTypeId: template.withholdingTypeId.optional(),
  ...schedule,
  every: schedule.every.optional(), noticeDays: schedule.noticeDays.optional(), projectId: schedule.projectId.optional(), rebillable: schedule.rebillable.optional(),
})
export const RecurringExpensePatch = z.object({ ...template, ...schedule }).partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it: no more notices or expenses. true brings it back; a `nextOn` already past moves on to the first renewal from today' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})
export const RecurringExpenseListQuery = z.object({
  active: z.enum(['true', 'false']).optional().transform(v => (v === undefined ? undefined : v === 'true')).meta({ description: 'true: only active; false: only archived; omitted: both' }),
  legalEntityId: id.optional(),
})

// ---- dates

const MONTHS: Record<RecurringPeriodUnit, number> = { month: 1, quarter: 3, year: 12 }
const pad = (n: number) => String(n).padStart(2, '0')

/** The renewal after `on`: `every` periods later, on `anchorDay` or the last day of that month if it is shorter. */
export function advanceDate(on: string, unit: RecurringPeriodUnit, every: number, anchorDay: number) {
  const [y, m] = on.split('-').map(Number) as [number, number]
  const index = y * 12 + (m - 1) + MONTHS[unit] * every
  const year = Math.floor(index / 12)
  const month = index % 12 + 1
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${pad(month)}-${pad(Math.min(anchorDay, lastDay))}`
}
const dayOf = (on: string) => Number(on.slice(8, 10))

// ---- reading

type Row = typeof recurringExpenses.$inferSelect

function selectView(db: DbOrTx, actor: Actor, where: SQL | undefined) {
  return db.select({
    r: recurringExpenses, entityName: legalEntities.name, supplierName: suppliers.name, categoryName: expenseCategories.name, projectName: projectNameFor(actor),
  }).from(recurringExpenses).innerJoin(legalEntities, eq(legalEntities.id, recurringExpenses.legalEntityId))
    .innerJoin(expenseCategories, eq(expenseCategories.id, recurringExpenses.categoryId)).leftJoin(suppliers, eq(suppliers.id, recurringExpenses.supplierId))
    .leftJoin(projects, eq(projects.id, recurringExpenses.projectId)).where(where)
}

function shape(v: Awaited<ReturnType<typeof selectView>>[number]) {
  const r = v.r
  return {
    id: r.id, legalEntity: { id: r.legalEntityId, name: v.entityName }, supplier: r.supplierId ? { id: r.supplierId, name: v.supplierName! } : null,
    category: { id: r.categoryId, name: v.categoryName }, description: r.description, documentKind: r.documentKind, currency: r.currency,
    lines: r.lines, withholdingTypeId: r.withholdingTypeId, estimatedTotal: r.estimatedTotal,
    periodUnit: r.periodUnit, every: r.every, nextOn: r.nextOn, noticeDays: r.noticeDays,
    project: r.projectId ? { id: r.projectId, name: v.projectName } : null, rebillable: r.rebillable,
    active: r.active, createdBy: r.createdBy, version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
  }
}

async function view(db: DbOrTx, actor: Actor, recurringId: string) {
  const [v] = await selectView(db, actor, eq(recurringExpenses.id, recurringId))
  return v ? shape(v) : notFound()
}

/** Active ones first, by their next date. */
export async function listRecurringExpenses(actor: Actor, f: Partial<z.output<typeof RecurringExpenseListQuery>> = {}) {
  requireAccounting(actor)
  const rows = await selectView(getDb(), actor, and(
    f.active === undefined ? undefined : eq(recurringExpenses.active, f.active),
    f.legalEntityId ? eq(recurringExpenses.legalEntityId, f.legalEntityId) : undefined,
  )).orderBy(sql`${recurringExpenses.active} desc`, asc(recurringExpenses.nextOn), asc(recurringExpenses.id))
  return rows.map(shape)
}

export async function getRecurringExpense(actor: Actor, recurringId: string) {
  requireAccounting(actor)
  return view(getDb(), actor, recurringId)
}

// ---- writing

const linesOf = (lines: z.output<typeof RecurringLineInput>[]): RecurringLineTemplate[] => lines.map(l => ({
  base: fromCents(toCents(l.base)), regime: l.regime, taxRateId: l.taxRateId ?? null, percent: l.percent ? unscaled(scaled(l.percent, 3), 3) : null,
}))

export async function createRecurringExpense(actor: Actor, input: z.output<typeof RecurringExpenseInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'recurring-expenses.create', async (tx) => {
    if (input.nextOn < await today(tx)) fail(400, 'next_on_past')
    const lines = linesOf(input.lines)
    const t = await resolveExpenseTemplate(tx, input.legalEntityId, {
      supplierId: input.supplierId ?? null, categoryId: input.categoryId, documentKind: input.documentKind, issueDate: input.nextOn,
      currency: input.currency, withholdingTypeId: input.withholdingTypeId, lines,
    }, null)
    const projectId = input.projectId ?? null
    if (projectId) await checkExpenseProject(tx, actor, projectId, t.entity.currency)
    const [row] = await tx.insert(recurringExpenses).values({
      legalEntityId: t.entity.id, supplierId: input.supplierId ?? null, categoryId: t.categoryId, description: input.description ?? null,
      documentKind: input.documentKind, currency: input.currency ?? t.entity.currency, lines, withholdingTypeId: t.withholdingTypeId, estimatedTotal: t.documentTotal,
      periodUnit: input.periodUnit, every: input.every ?? 1, anchorDay: dayOf(input.nextOn), nextOn: input.nextOn, noticeDays: input.noticeDays ?? 3,
      projectId, rebillable: !!projectId && !!input.rebillable, createdBy: actor.userId,
    }).returning({ id: recurringExpenses.id })
    await audit(tx, actor, 'recurring_expense.create', 'recurring_expense', row!.id, { legalEntityId: t.entity.id, periodUnit: input.periodUnit, nextOn: input.nextOn })
    return view(tx, actor, row!.id)
  })
}

/**
 * Edit, archive (`active: false`) or bring back a recurring expense (optimistic `version`). A new `nextOn` (today or
 * later) sets the anchor day; brought back with a `nextOn` already past, it moves on to the first renewal from today
 * (the renewals while archived are not made). The template is checked again only when a template field changes, so
 * archiving always works. The expenses it already made do not change.
 */
export async function updateRecurringExpense(actor: Actor, recurringId: string, patch: z.output<typeof RecurringExpensePatch>) {
  requireAccounting(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(recurringExpenses).where(eq(recurringExpenses.id, recurringId)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const day = await today(tx)
    const next: Partial<Row> = {}
    if (set.nextOn !== undefined && set.nextOn !== cur!.nextOn) {
      if (set.nextOn < day) fail(400, 'next_on_past')
      Object.assign(next, { nextOn: set.nextOn, anchorDay: dayOf(set.nextOn) })
    }
    for (const k of ['description', 'periodUnit', 'every', 'noticeDays', 'active'] as const) {
      if (set[k] !== undefined) Object.assign(next, { [k]: set[k] })
    }
    const pick = <K extends keyof typeof set & keyof Row>(k: K) => (set[k] === undefined ? cur![k] : set[k]) as Row[K]
    const templateChanged = (['supplierId', 'categoryId', 'documentKind', 'currency', 'withholdingTypeId', 'lines'] as const).some(k => set[k] !== undefined)
    if (templateChanged) {
      const lines = set.lines ? linesOf(set.lines) : cur!.lines
      const t = await resolveExpenseTemplate(tx, cur!.legalEntityId, {
        supplierId: pick('supplierId'), categoryId: pick('categoryId'), documentKind: pick('documentKind'), issueDate: next.nextOn ?? cur!.nextOn,
        currency: pick('currency'), withholdingTypeId: pick('withholdingTypeId'), lines,
      }, { categoryId: cur!.categoryId, supplierId: cur!.supplierId })
      Object.assign(next, {
        supplierId: pick('supplierId'), categoryId: t.categoryId, documentKind: pick('documentKind'), currency: pick('currency'), lines,
        withholdingTypeId: t.withholdingTypeId, estimatedTotal: t.documentTotal,
      })
    }
    const projectId = pick('projectId')
    if (projectId && projectId !== cur!.projectId) {
      const [entity] = await tx.select({ currency: legalEntities.currency }).from(legalEntities).where(eq(legalEntities.id, cur!.legalEntityId))
      await checkExpenseProject(tx, actor, projectId, entity!.currency)
    }
    Object.assign(next, { projectId, rebillable: !!projectId && pick('rebillable') })
    // Brought back late: the first renewal from today, on its anchor day.
    const restored = set.active === true && !cur!.active
    let nextOn = next.nextOn ?? cur!.nextOn
    if (restored) {
      const unit = next.periodUnit ?? cur!.periodUnit
      const every = next.every ?? cur!.every
      while (nextOn < day) nextOn = advanceDate(nextOn, unit, every, next.anchorDay ?? cur!.anchorDay)
      next.nextOn = nextOn
    }
    await tx.update(recurringExpenses).set({ ...next, version: version + 1, updatedAt: new Date() }).where(eq(recurringExpenses.id, recurringId))
    const action = set.active === false && cur!.active ? 'archive' : restored ? 'restore' : 'update'
    await audit(tx, actor, `recurring_expense.${action}`, 'recurring_expense', recurringId, { fields: Object.keys(set), ...(next.nextOn ? { nextOn: next.nextOn } : {}) })
    return view(tx, actor, recurringId)
  })
}

// ---- the scheduler

/** Renewals made in one run for one recurring expense when the scheduler was down for a while. */
const MAX_CATCH_UP = 24

/**
 * The expenses are written with the recurring expense's creator as `created_by` (the audit records no actor and the
 * recurring expense's id). This actor never reaches a route: it only carries that id into the expenses service.
 */
const creatorOf = (userId: string): Actor => ({ userId, role: 'member', kind: 'person', canViewFinance: false, canPublish: false, canEditOthersTime: false, canManageAccounting: true })

/** Its notices' title: the supplier, else the concept, else the category; never amounts. */
async function titleOf(db: DbOrTx, r: Pick<Row, 'supplierId' | 'description' | 'categoryId'>) {
  const [s] = r.supplierId ? await db.select({ name: suppliers.name }).from(suppliers).where(eq(suppliers.id, r.supplierId)) : []
  if (s?.name ?? r.description) return (s?.name ?? r.description)!
  const [c] = await db.select({ name: expenseCategories.name }).from(expenseCategories).where(eq(expenseCategories.id, r.categoryId))
  return c!.name
}

/** Tell the accounting people that the renewal of `nextOn` was not made, once per renewal. */
async function notifyFailed(db: DbOrTx, r: Row, nextOn: string) {
  const title = await titleOf(db, r)
  for (const p of await accountingPeople(db)) {
    await notify(db, { userId: p.id, kind: 'expense_recurring_failed', title, resourceType: 'recurring_expense', resourceId: r.id, path: '/accounting?tab=recurring', dedupeKey: `expense-recurring-failed:${r.id}:${nextOn}` })
  }
}

/**
 * One renewal of a due recurring expense, in its own transaction; null when there is none (not due, or taken).
 * `expenseId` is null when the renewal fell in a closed period and was skipped.
 */
async function renewOnce(recurringId: string, day: string): Promise<{ expenseId: string | null } | null> {
  return getDb().transaction(async (tx) => {
    const [r] = await tx.select().from(recurringExpenses)
      .where(and(eq(recurringExpenses.id, recurringId), eq(recurringExpenses.active, true), sql`${recurringExpenses.nextOn} <= ${day}::date`))
      .for('update', { skipLocked: true })
    if (!r) return null
    const nextOn = advanceDate(r.nextOn, r.periodUnit, r.every, r.anchorDay)
    // Already made (e.g. `next_on` was set back by hand): only move on.
    const [made] = await tx.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.recurringExpenseId, r.id), eq(expenses.issueDate, r.nextOn)))
    let expenseId = made?.id ?? null
    // In a closed period (OR-7) the expense is not made (confirming it would be refused anyway): move on and tell.
    const closedUntil = made ? null : await closedUntilOf(tx, r.legalEntityId)
    if (closedUntil && r.nextOn <= closedUntil) {
      await tx.update(recurringExpenses).set({ nextOn, version: r.version + 1, updatedAt: new Date() }).where(eq(recurringExpenses.id, r.id))
      await audit(tx, null, 'recurring_expense.renew', 'recurring_expense', r.id, { issueDate: r.nextOn, nextOn, expenseId: null, skipped: 'period_closed' })
      await notifyFailed(tx, r, r.nextOn)
      return { expenseId: null }
    }
    if (!made) {
      const e = await insertExpense(tx, creatorOf(r.createdBy), ExpenseInput.parse({
        legalEntityId: r.legalEntityId, supplierId: r.supplierId, categoryId: r.categoryId, description: r.description, documentKind: r.documentKind,
        issueDate: r.nextOn, currency: r.currency, withholdingTypeId: r.withholdingTypeId, projectId: r.projectId, rebillable: r.rebillable,
        lines: r.lines.map(l => ({ base: l.base, regime: l.regime, taxRateId: l.taxRateId, percent: l.percent })),
      }), { status: 'to_confirm', recurringExpenseId: r.id })
      expenseId = e.id
      const title = e.supplier?.name ?? e.description ?? e.category.name
      for (const p of await accountingPeople(tx)) {
        await notify(tx, { userId: p.id, kind: 'expense_to_confirm', title, resourceType: 'expense', resourceId: e.id, path: `/accounting/expenses/${e.id}`, dedupeKey: `expense-to-confirm:${e.id}` })
      }
    }
    await tx.update(recurringExpenses).set({ nextOn, version: r.version + 1, updatedAt: new Date() }).where(eq(recurringExpenses.id, r.id))
    await audit(tx, null, 'recurring_expense.renew', 'recurring_expense', r.id, { issueDate: r.nextOn, nextOn, expenseId })
    return { expenseId }
  })
}

/**
 * A renewal that failed (its template no longer resolves): the first time for this renewal, the trail records it
 * (`recurring_expense.renew_failed`, the code only), the accounting people hear it and the log says it; the next runs
 * try again silently. The row is held so two runs at once tell it once.
 */
async function reportFailure(recurringId: string, code: string) {
  await getDb().transaction(async (tx) => {
    const [r] = await tx.select().from(recurringExpenses).where(eq(recurringExpenses.id, recurringId)).for('update', { skipLocked: true })
    if (!r) return
    const [told] = await tx.select({ id: auditEvents.id }).from(auditEvents).where(and(
      eq(auditEvents.action, 'recurring_expense.renew_failed'), eq(auditEvents.resourceType, 'recurring_expense'), eq(auditEvents.resourceId, r.id),
      sql`${auditEvents.changes}->>'issueDate' = ${r.nextOn}`,
    )).limit(1)
    if (told) return
    await audit(tx, null, 'recurring_expense.renew_failed', 'recurring_expense', r.id, { issueDate: r.nextOn, code })
    await notifyFailed(tx, r, r.nextOn)
    console.error('[recurring-expenses] renewal failed', code)
  })
}

/**
 * Run by the scheduler, from 08:00 local time. Due recurring expenses make their `to_confirm` expense (every renewal
 * missed while the scheduler was down, up to 24 each run) and move on; then those `notice_days` or fewer before their
 * next date are announced, once per renewal. A template that no longer resolves (an archived category, a rate out of
 * force) is skipped and tried again on the next run; the first failure of each renewal is told and logged by its code.
 * A renewal dated in a closed period is skipped for good. Returns what it did.
 */
export async function runRecurringExpenses(now = new Date()) {
  const db = getDb()
  const day = await morningOf(db, now)
  if (!day) return { created: 0, notices: 0 }
  let created = 0
  const due = await db.select({ id: recurringExpenses.id }).from(recurringExpenses)
    .where(and(eq(recurringExpenses.active, true), sql`${recurringExpenses.nextOn} <= ${day}::date`)).orderBy(asc(recurringExpenses.nextOn), asc(recurringExpenses.id))
  for (const { id: recurringId } of due) {
    try {
      for (let i = 0; i < MAX_CATCH_UP; i++) {
        const made = await renewOnce(recurringId, day)
        if (made === null) break
        if (made.expenseId) created++
      }
    }
    catch (err) {
      const code = (err as { data?: { code?: string } }).data?.code ?? (err as Error).name
      await reportFailure(recurringId, code).catch(() => console.error('[recurring-expenses] renewal failed', code))
    }
  }

  let notices = 0
  const soon = await db.select({ id: recurringExpenses.id, nextOn: recurringExpenses.nextOn, supplier: suppliers.name, description: recurringExpenses.description, category: expenseCategories.name })
    .from(recurringExpenses).innerJoin(expenseCategories, eq(expenseCategories.id, recurringExpenses.categoryId)).leftJoin(suppliers, eq(suppliers.id, recurringExpenses.supplierId))
    .where(and(
      eq(recurringExpenses.active, true), sql`${recurringExpenses.noticeDays} > 0`, sql`${recurringExpenses.nextOn} > ${day}::date`,
      sql`${recurringExpenses.nextOn} - ${recurringExpenses.noticeDays} <= ${day}::date`,
    )).orderBy(asc(recurringExpenses.nextOn), asc(recurringExpenses.id))
  if (soon.length) {
    const people = await accountingPeople(db)
    for (const r of soon) {
      const title = r.supplier ?? r.description ?? r.category
      for (const p of people) {
        if (await notify(db, { userId: p.id, kind: 'expense_recurring_due', title, resourceType: 'recurring_expense', resourceId: r.id, path: '/accounting?tab=recurring', dedupeKey: `expense-recurring-due:${r.id}:${r.nextOn}` })) notices++
      }
    }
  }
  return { created, notices }
}
