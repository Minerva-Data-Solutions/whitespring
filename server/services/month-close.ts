// Month close (v0.17.0, month-close 02–05): per client × issuing company × currency and month, what should be invoiced —
// billable sessions of hourly projects rounded and valued at the price of their day, the month's amount of fixed-price
// projects (set by a person), and rebillable direct costs. A draft is computed on read; a closed month is a frozen
// snapshot (see OR-2). Finance permission only; never in the portal. Since v0.24.0 (accounting-invoicing OR-9) a closed
// month can become an invoice draft (`accounting/month-close-invoice.ts`); issuing it marks the close «sent».
import { and, asc, eq, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import {
  budgetRevisions, clientAccounts, directCosts, invoices, legalEntities, monthCloseFixedAmounts, monthCloseLines, monthCloses,
  projectHourlyRates, projects, tasks, timeEntries, user, workAreas, type InvoiceStatus,
} from '../database/schema'
import { fromCents, toCents } from '../../shared/utils/money'
import { addMonths, fromZoned, isMonth } from '../../shared/utils/tz'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { accrueSession } from './hourly'
import { bankLedger } from './hour-bank'
import { onceByKey } from './idempotency'
import { civilDate, requireVisibleProject } from './projects'
import { requireFinance } from './rates'
import { getSettings } from './settings'
import type { ContractType } from '../database/schema/work'
import { toCsv } from './exports'
import { assertMonthsOpen, groupClosed, groupKeyString, lockGroupMonth, projectGroup, type GroupKey } from './month-lock'

export type { GroupKey }

type Ref = { id: string, name: string }
export type BlockerCode = 'needs_review' | 'timer_running' | 'unpriced' | 'hidden_projects'
export interface Blocker { code: BlockerCode, count: number, userId?: string, name?: string, taskId?: string, taskTitle?: string, projectId?: string, projectName?: string }
export interface HoursLine { project: Ref, rateId: string | null, hourlyAmount: string | null, sessions: number, billedSeconds: number, amount: string }
export interface FixedLine { project: Ref, agreed: string | null, sent: string, pending: string | null, amount: string | null, reason: string | null }
export interface CostLine { project: Ref, id: string | null, description: string, incurredOn: string | null, amount: string }
/** An hour bank's month (v0.18.0): its fee and its balance in seconds; the hours over it are `hours` lines. */
export interface BankLine { project: Ref, fee: string, includedSeconds: number, carriedSeconds: number, usedSeconds: number, expiredSeconds: number, overSeconds: number }
export interface MonthCloseGroup {
  month: string
  key: GroupKey
  client: Ref
  legalEntity: Ref | null
  currency: string
  status: 'draft' | 'closed' | 'sent'
  id: string | null
  version: number | null
  hours: HoursLine[]
  fixed: FixedLine[]
  costs: CostLine[]
  bank: BankLine[]
  nonBillable: { sessions: number, seconds: number }
  total: string
  complete: boolean
  /** A draft with something to invoice and nothing that stops it. */
  canClose: boolean
  blockers: Blocker[]
  closedAt: string | null
  closedBy: Ref | null
  sentAt: string | null
  externalRef: string | null
  externalDate: string | null
  /** The invoice made from it (accounting-invoicing OR-9): the latest one, whatever its state. */
  invoice: { id: string, number: string | null, status: InvoiceStatus } | null
}

export function assertMonth(month: string) {
  if (!isMonth(month)) fail(400, 'invalid_month')
}
/** The month's first day, the next month's first day, and the instants that bound it in the installation time zone. */
export function monthBounds(month: string, tz: string) {
  const first = `${month}-01`
  const next = `${addMonths(month, 1)}-01`
  return { first, next, from: fromZoned(first, 0, tz), to: fromZoned(next, 0, tz) }
}
export const monthOf = (date: string) => date.slice(0, 7)
const sameKey = (a: GroupKey, b: GroupKey) => groupKeyString(a) === groupKeyString(b)
const iso = (d: Date | null) => d?.toISOString() ?? null

/** A fixed-price project shows up for its month while there is something to decide: still open or worked that month. */
const FIXED_OPEN_STATUSES = new Set(['active', 'on_hold'])

interface ProjectRow {
  id: string, name: string, clientId: string | null, legalEntityId: string | null, currency: string, status: string,
  contractType: ContractType, incrementMinutes: number, visible: boolean,
}

/** Everything a month needs, loaded once (all business projects; invisible ones only count as hidden). */
async function loadMonth(db: DbOrTx, actor: Actor, month: string) {
  const { timezone } = await getSettings(db)
  const b = monthBounds(month, timezone)
  const projectRows: ProjectRow[] = await db.select({
    id: projects.id, name: projects.name, clientId: projects.clientId, legalEntityId: projects.legalEntityId, currency: projects.currency,
    status: projects.status, contractType: projects.contractType, incrementMinutes: projects.billingIncrementMinutes,
    visible: sql<boolean>`(${projectVisible(actor)})`,
  }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(eq(workAreas.kind, 'business'))
  const ids = projectRows.map(p => p.id)
  if (!ids.length) return { timezone, b, projectRows, sessions: [], prices: [], costs: [], fixed: [], agreed: [], sent: [], closes: [], lines: [], banks: new Map<string, BankOfMonth>() }
  const [sessions, prices, costs, fixed, agreed, sent, closes] = await Promise.all([
    db.select({
      id: timeEntries.id, projectId: tasks.projectId, taskId: tasks.id, taskTitle: tasks.title, userId: timeEntries.userId, userName: user.name,
      seconds: timeEntries.durationSeconds, startedAt: timeEntries.startedAt, endedAt: timeEntries.endedAt, billable: timeEntries.billable, needsReview: timeEntries.needsReview,
    }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).innerJoin(user, eq(user.id, timeEntries.userId))
      .where(and(inArray(tasks.projectId, ids), gte(timeEntries.startedAt, b.from), lt(timeEntries.startedAt, b.to))),
    db.select().from(projectHourlyRates).where(inArray(projectHourlyRates.projectId, ids)).orderBy(asc(projectHourlyRates.validFrom)),
    db.select({ id: directCosts.id, projectId: directCosts.projectId, description: directCosts.description, amount: directCosts.amount, incurredOn: directCosts.incurredOn })
      .from(directCosts).where(and(inArray(directCosts.projectId, ids), isNull(directCosts.deletedAt), eq(directCosts.rebillable, true), gte(directCosts.incurredOn, b.first), lt(directCosts.incurredOn, b.next)))
      .orderBy(asc(directCosts.incurredOn), asc(directCosts.createdAt)),
    db.select().from(monthCloseFixedAmounts).where(and(inArray(monthCloseFixedAmounts.projectId, ids), eq(monthCloseFixedAmounts.month, month))),
    db.selectDistinctOn([budgetRevisions.projectId], { projectId: budgetRevisions.projectId, agreedAmount: budgetRevisions.agreedAmount })
      .from(budgetRevisions).where(inArray(budgetRevisions.projectId, ids)).orderBy(budgetRevisions.projectId, sql`${budgetRevisions.revision} desc`),
    db.select({ projectId: monthCloseLines.projectId, amount: sql<string>`sum(${monthCloseLines.amount})::text` }).from(monthCloseLines)
      .innerJoin(monthCloses, eq(monthCloses.id, monthCloseLines.closeId))
      .where(and(eq(monthCloseLines.kind, 'fixed'), inArray(monthCloseLines.projectId, ids), ne(monthCloses.month, month))).groupBy(monthCloseLines.projectId),
    db.select({
      id: monthCloses.id, clientId: monthCloses.clientId, legalEntityId: monthCloses.legalEntityId, currency: monthCloses.currency, status: monthCloses.status,
      total: monthCloses.total, closedAt: monthCloses.closedAt, closedById: monthCloses.closedBy, closedByName: user.name, sentAt: monthCloses.sentAt,
      externalRef: monthCloses.externalRef, externalDate: monthCloses.externalDate, version: monthCloses.version,
      invoiceId: monthCloses.invoiceId, invoiceNumber: invoices.number, invoiceStatus: invoices.status,
    }).from(monthCloses).innerJoin(user, eq(user.id, monthCloses.closedBy)).leftJoin(invoices, eq(invoices.id, monthCloses.invoiceId)).where(eq(monthCloses.month, month)),
  ])
  const lines = closes.length
    ? await db.select({ line: monthCloseLines, projectName: projects.name }).from(monthCloseLines).innerJoin(projects, eq(projects.id, monthCloseLines.projectId))
      .where(inArray(monthCloseLines.closeId, closes.map(c => c.id))).orderBy(asc(monthCloseLines.position))
    : []
  // Hour banks (v0.18.0): this month's balance of each bank in force, and whether it started before this month.
  const banks = new Map<string, BankOfMonth>()
  for (const p of projectRows.filter(x => x.contractType === 'hour_bank')) {
    const ledger = await bankLedger(db, p.id, month)
    const m = ledger.at(-1)
    if (m?.month === month) banks.set(p.id, { ...m, startsBefore: ledger.length > 1 })
  }
  return { timezone, b, projectRows, sessions, prices, costs, fixed, agreed, sent, closes, lines, banks }
}
type BankOfMonth = Awaited<ReturnType<typeof bankLedger>>[number] & { startsBefore: boolean }

type Loaded = Awaited<ReturnType<typeof loadMonth>>

type Names = { clients: Map<string, string>, entities: Map<string, string> }

/** A draft with nothing in it: the starting point of every group. */
function emptyGroup(month: string, key: GroupKey, names: Names): MonthCloseGroup {
  return {
    month, key, client: { id: key.clientId, name: names.clients.get(key.clientId) ?? '' },
    legalEntity: key.legalEntityId ? { id: key.legalEntityId, name: names.entities.get(key.legalEntityId) ?? '' } : null,
    currency: key.currency, status: 'draft', id: null, version: null, hours: [], fixed: [], costs: [], bank: [], nonBillable: { sessions: 0, seconds: 0 },
    total: '0.00', complete: true, canClose: false, blockers: [], closedAt: null, closedBy: null, sentAt: null, externalRef: null, externalDate: null, invoice: null,
  }
}

/** Pure: the draft of every group of the month, plus the projects without a client that have something billable. */
function draftGroups(d: Loaded, month: string, names: Names) {
  const groups = new Map<string, MonthCloseGroup & { cents: bigint }>()
  const withoutClient = new Map<string, { project: Ref, currency: string, billableSeconds: number, rebillableCosts: bigint }>()
  const keyOf = (p: ProjectRow): GroupKey => ({ clientId: p.clientId!, legalEntityId: p.legalEntityId, currency: p.currency })
  const group = (p: ProjectRow) => {
    const key = keyOf(p)
    const k = groupKeyString(key)
    let g = groups.get(k)
    if (!g) {
      g = { ...emptyGroup(month, key, names), cents: 0n }
      groups.set(k, g)
    }
    return g
  }
  const bump = (g: MonthCloseGroup, b: Blocker, same: (x: Blocker) => boolean) => {
    const found = g.blockers.find(x => x.code === b.code && same(x))
    if (found) found.count += b.count
    else g.blockers.push(b)
  }

  for (const p of d.projectRows) {
    const ref = { id: p.id, name: p.name }
    const sessions = d.sessions.filter(s => s.projectId === p.id)
    const closed = sessions.filter(s => s.endedAt != null)
    const billable = closed.filter(s => s.billable)
    const costs = d.costs.filter(c => c.projectId === p.id)
    const fixedRow = d.fixed.find(f => f.projectId === p.id)
    const agreed = d.agreed.find(a => a.projectId === p.id)?.agreedAmount ?? null
    const sentCents = toCents(d.sent.find(s => s.projectId === p.id)?.amount ?? '0')
    const pendingCents = agreed == null ? null : toCents(agreed) - sentCents
    const fixedCandidate = p.contractType === 'fixed_price'
      && (fixedRow != null || closed.length > 0 || (FIXED_OPEN_STATUSES.has(p.status) && pendingCents != null && pendingCents > 0n))
    const bank = d.banks.get(p.id)
    // An hour bank outside its months is billed like an hourly project.
    const hourlyCandidate = (p.contractType === 'hourly' || (p.contractType === 'hour_bank' && !bank)) && billable.length > 0
    // Any session of the month counts: a non-billable one to review or a running timer still stops the close.
    if (!fixedCandidate && !hourlyCandidate && !bank && !costs.length && !sessions.length) continue

    if (!p.clientId) {
      if (!p.visible) continue
      if (!billable.length && !costs.length) continue
      withoutClient.set(p.id, {
        project: ref, currency: p.currency, billableSeconds: billable.reduce((n, s) => n + (s.seconds ?? 0), 0),
        rebillableCosts: costs.reduce((n, c) => n + toCents(c.amount), 0n),
      })
      continue
    }
    const g = group(p)
    if (!p.visible) {
      bump(g, { code: 'hidden_projects', count: 1 }, () => true)
      continue
    }
    // Blockers: sessions to review and timers running inside the month, in any included project.
    for (const s of sessions) {
      if (s.endedAt == null) bump(g, { code: 'timer_running', count: 1, userId: s.userId, name: s.userName, taskId: s.taskId, taskTitle: s.taskTitle }, x => x.userId === s.userId && x.taskId === s.taskId)
      else if (s.needsReview) bump(g, { code: 'needs_review', count: 1, userId: s.userId, name: s.userName, taskId: s.taskId, taskTitle: s.taskTitle }, x => x.userId === s.userId && x.taskId === s.taskId)
    }
    for (const s of closed.filter(x => !x.billable)) {
      g.nonBillable.sessions++
      g.nonBillable.seconds += s.seconds ?? 0
    }
    if (hourlyCandidate) {
      const prices = d.prices.filter(x => x.projectId === p.id)
      const byRate = new Map<string, HoursLine & { cents: bigint }>()
      for (const s of billable) {
        const v = accrueSession({ id: s.id, projectId: p.id, seconds: s.seconds ?? 0, date: civilDate(d.timezone, s.startedAt) }, prices, { contractType: 'hourly', incrementMinutes: p.incrementMinutes })
        if (v.cents == null) {
          bump(g, { code: 'unpriced', count: 1, projectId: p.id, projectName: p.name }, x => x.projectId === p.id)
          continue
        }
        const line = byRate.get(v.price.id) ?? { project: ref, rateId: v.price.id, hourlyAmount: v.price.hourlyAmount, sessions: 0, billedSeconds: 0, amount: '0.00', cents: 0n }
        line.sessions++
        line.billedSeconds += v.billedSeconds
        line.cents += v.cents
        byRate.set(v.price.id, line)
      }
      for (const { cents, ...line } of byRate.values()) {
        g.hours.push({ ...line, amount: fromCents(cents) })
        g.cents += cents
      }
    }
    if (bank) {
      // The fee, always; the hours over the bank at the project's price of each day (unknown without one).
      g.bank.push({ project: ref, fee: bank.fee, includedSeconds: bank.includedSeconds, carriedSeconds: bank.carriedSeconds, usedSeconds: bank.usedSeconds, expiredSeconds: bank.expiredSeconds, overSeconds: bank.overSeconds })
      g.cents += toCents(bank.fee)
      const byPrice = new Map<string, HoursLine & { cents: bigint }>()
      for (const s of bank.sessions.filter(x => x.overSeconds > 0)) {
        if (s.overCents == null) {
          bump(g, { code: 'unpriced', count: 1, projectId: p.id, projectName: p.name }, x => x.projectId === p.id)
          continue
        }
        const price = s.priceCents == null ? '' : fromCents(s.priceCents)
        const line = byPrice.get(price) ?? { project: ref, rateId: null, hourlyAmount: price, sessions: 0, billedSeconds: 0, amount: '0.00', cents: 0n }
        line.sessions++
        line.billedSeconds += s.overSeconds
        line.cents += s.overCents
        byPrice.set(price, line)
      }
      for (const { cents, ...line } of byPrice.values()) {
        g.hours.push({ ...line, amount: fromCents(cents) })
        g.cents += cents
      }
    }
    if (fixedCandidate) {
      g.fixed.push({
        project: ref, agreed, sent: fromCents(sentCents), pending: pendingCents == null ? null : fromCents(pendingCents),
        amount: fixedRow?.amount ?? null, reason: fixedRow?.reason ?? null,
      })
      if (fixedRow) g.cents += toCents(fixedRow.amount)
    }
    for (const c of costs) {
      g.costs.push({ project: ref, id: c.id, description: c.description, incurredOn: c.incurredOn, amount: c.amount })
      g.cents += toCents(c.amount)
    }
  }
  for (const g of groups.values()) {
    g.total = fromCents(g.cents)
    g.complete = !g.blockers.some(b => b.code === 'unpriced' || b.code === 'hidden_projects')
    g.canClose = !g.blockers.length && (g.hours.length > 0 || g.costs.length > 0 || g.bank.length > 0 || g.fixed.some(f => f.amount != null))
    g.hours.sort((a, b) => a.project.name.localeCompare(b.project.name, 'ca'))
    g.fixed.sort((a, b) => a.project.name.localeCompare(b.project.name, 'ca'))
  }
  return { groups, withoutClient }
}

/** Pure: a closed group as frozen — its stored lines, no blockers. */
function frozenGroup(d: Loaded, month: string, close: Loaded['closes'][number], names: Names): MonthCloseGroup {
  const key = { clientId: close.clientId, legalEntityId: close.legalEntityId, currency: close.currency }
  const lines = d.lines.filter(l => l.line.closeId === close.id)
  // Lines of a project the viewer cannot see keep their amount, but none of its text (name, reason, cost description).
  const visible = new Set(d.projectRows.filter(p => p.visible).map(p => p.id))
  const shown = (l: (typeof lines)[number]) => visible.has(l.line.projectId)
  const ref = (l: (typeof lines)[number]) => ({ id: l.line.projectId, name: shown(l) ? l.projectName : '' })
  const text = (l: (typeof lines)[number]) => (shown(l) ? l.line.description : '')
  return {
    ...emptyGroup(month, key, names), status: close.status, id: close.id, version: close.version,
    hours: lines.filter(l => l.line.kind === 'hours').map(l => ({ project: ref(l), rateId: l.line.sourceId, hourlyAmount: l.line.unitAmount, sessions: l.line.sessions ?? 0, billedSeconds: l.line.billedSeconds ?? 0, amount: l.line.amount })),
    fixed: lines.filter(l => l.line.kind === 'fixed').map(l => ({ project: ref(l), agreed: null, sent: '0.00', pending: null, amount: l.line.amount, reason: shown(l) ? l.line.description : null })),
    costs: lines.filter(l => l.line.kind === 'cost').map(l => ({ project: ref(l), id: shown(l) ? l.line.sourceId : null, description: text(l), incurredOn: null, amount: l.line.amount })),
    bank: lines.filter(l => l.line.kind === 'hour_bank' && l.line.bank).map(l => ({ project: ref(l), fee: l.line.amount, ...l.line.bank! })),
    total: close.total,
    closedAt: iso(close.closedAt), closedBy: { id: close.closedById, name: close.closedByName }, sentAt: iso(close.sentAt),
    externalRef: close.externalRef, externalDate: close.externalDate,
    invoice: close.invoiceId ? { id: close.invoiceId, number: close.invoiceNumber, status: close.invoiceStatus! } : null,
  }
}

async function namesFor(db: DbOrTx, groups: GroupKey[]) {
  const clientIds = [...new Set(groups.map(g => g.clientId))]
  const entityIds = [...new Set(groups.map(g => g.legalEntityId).filter((x): x is string => x != null))]
  const [c, e] = await Promise.all([
    clientIds.length ? db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts).where(inArray(clientAccounts.id, clientIds)) : [],
    entityIds.length ? db.select({ id: legalEntities.id, name: legalEntities.name }).from(legalEntities).where(inArray(legalEntities.id, entityIds)) : [],
  ])
  return { clients: new Map(c.map(x => [x.id, x.name])), entities: new Map(e.map(x => [x.id, x.name])) }
}

/** Every group of a month: closed ones frozen, the rest as drafts computed now. */
export async function computeMonth(db: DbOrTx, actor: Actor, month: string) {
  const d = await loadMonth(db, actor, month)
  const keys = [
    ...d.projectRows.filter(p => p.clientId).map(p => ({ clientId: p.clientId!, legalEntityId: p.legalEntityId, currency: p.currency })),
    ...d.closes.map(c => ({ clientId: c.clientId, legalEntityId: c.legalEntityId, currency: c.currency })),
  ]
  const names = await namesFor(db, keys)
  const { groups, withoutClient } = draftGroups(d, month, names)
  const out = new Map<string, MonthCloseGroup>()
  for (const [k, { cents: _, ...g }] of groups) out.set(k, g)
  for (const c of d.closes) {
    const g = frozenGroup(d, month, c, names)
    out.set(groupKeyString(g.key), g)
  }
  const list = [...out.values()].sort((a, b) => a.client.name.localeCompare(b.client.name, 'ca')
    || (a.legalEntity?.name ?? '').localeCompare(b.legalEntity?.name ?? '', 'ca') || a.currency.localeCompare(b.currency))
  return {
    groups: list,
    withoutClient: [...withoutClient.values()].sort((a, b) => a.project.name.localeCompare(b.project.name, 'ca'))
      .map(w => ({ ...w, rebillableCosts: fromCents(w.rebillableCosts) })),
  }
}

const countOf = (g: MonthCloseGroup, code: BlockerCode) => g.blockers.filter(b => b.code === code).reduce((n, b) => n + b.count, 0)

/** GET /month-closes: one row per group of the month with its state, total and what stops closing it. */
export async function listMonth(actor: Actor, month: string) {
  requireFinance(actor)
  assertMonth(month)
  const m = await computeMonth(getDb(), actor, month)
  return {
    month,
    groups: m.groups.map(g => ({
      key: g.key, client: g.client, legalEntity: g.legalEntity, currency: g.currency, status: g.status, id: g.id, total: g.total, complete: g.complete, canClose: g.canClose,
      blockers: { needsReview: countOf(g, 'needs_review'), timerRunning: countOf(g, 'timer_running'), unpriced: countOf(g, 'unpriced'), hiddenProjects: countOf(g, 'hidden_projects') },
    })),
    withoutClient: m.withoutClient,
  }
}

/** GET /month-closes/group: one group in detail (404 when the month has nothing for it). */
export async function groupDetail(actor: Actor, month: string, key: GroupKey, db: DbOrTx = getDb()) {
  requireFinance(actor)
  assertMonth(month)
  const g = (await computeMonth(db, actor, month)).groups.find(x => sameKey(x.key, key))
  return g ?? notFound()
}

/** PUT /month-closes/fixed-amounts: what a fixed-price project invoices this month (null removes it). */
export async function setFixedAmount(actor: Actor, input: { month: string, projectId: string, amount: string | null, reason?: string }, key?: string) {
  requireFinance(actor)
  assertMonth(input.month)
  return onceByKey(actor.userId, key, `month_close.fixed:${input.projectId}:${input.month}`, async (tx) => {
    const p = await requireVisibleProject(actor, input.projectId, tx)
    if (p.contractType !== 'fixed_price') fail(400, 'not_fixed_price')
    const key = await projectGroup(tx, p.id)
    if (!key) fail(400, 'no_client')
    await assertMonthsOpen(tx, key, [input.month])
    const reason = input.reason?.trim() ?? ''
    if (input.amount == null) {
      await tx.delete(monthCloseFixedAmounts).where(and(eq(monthCloseFixedAmounts.projectId, p.id), eq(monthCloseFixedAmounts.month, input.month)))
    }
    else {
      if (!reason) fail(400, 'reason_required')
      await tx.insert(monthCloseFixedAmounts).values({ projectId: p.id, month: input.month, amount: input.amount, reason, updatedBy: actor.userId })
        .onConflictDoUpdate({ target: [monthCloseFixedAmounts.projectId, monthCloseFixedAmounts.month], set: { amount: input.amount, reason, updatedBy: actor.userId, updatedAt: new Date() } })
    }
    await audit(tx, actor, 'month_close.fixed_amount', 'project', p.id, { month: input.month, amount: input.amount })
    const g = (await computeMonth(tx, actor, input.month)).groups.find(x => sameKey(x.key, key!))
    // Removing the amount of a project with nothing else to decide this month takes it out of the month.
    const line: FixedLine = g?.fixed.find(f => f.project.id === p.id) ?? { project: { id: p.id, name: p.name }, agreed: null, sent: '0.00', pending: null, amount: null, reason: null }
    return { month: input.month, ...line, overPending: line.amount != null && line.pending != null && toCents(line.amount) > toCents(line.pending) }
  })
}

// ---- close, reopen, sent (month-close 03–04) ---------------------------------------------------------------------

export interface CloseInput extends GroupKey { month: string, preview?: boolean }

/**
 * POST /month-closes/close. With `preview` it returns the group as it would be frozen (blockers included) and writes
 * nothing. Otherwise it freezes the lines in one transaction, under the group's month lock: nothing may change it
 * while it is closed.
 */
export async function closeGroup(actor: Actor, input: CloseInput, key?: string) {
  requireFinance(actor)
  assertMonth(input.month)
  const groupKey: GroupKey = { clientId: input.clientId, legalEntityId: input.legalEntityId ?? null, currency: input.currency }
  if (input.preview) return groupDetail(actor, input.month, groupKey)
  return onceByKey(actor.userId, key, `month_close.close:${groupKeyString(groupKey)}|${input.month}`, async (tx) => {
    await lockGroupMonth(tx, groupKey, input.month)
    if (await groupClosed(tx, input.month, groupKey)) fail(409, 'already_closed')
    const g = (await computeMonth(tx, actor, input.month)).groups.find(x => sameKey(x.key, groupKey))
    const fixed = g?.fixed.filter(f => f.amount != null) ?? []
    if (!g || (!g.canClose && !g.blockers.length)) fail(400, 'empty_group')
    if (g!.blockers.length) fail(409, 'close_blocked', { blockers: g!.blockers })
    // An hour bank carries hours from month to month: its months close in order (hour-bank 04).
    for (const b of g!.bank) {
      if ((await bankLedger(tx, b.project.id, input.month)).length > 1 && !(await groupClosed(tx, addMonths(input.month, -1), groupKey))) fail(409, 'previous_month_open', { month: addMonths(input.month, -1) })
    }
    const { timezone } = await getSettings(tx)
    const b = monthBounds(input.month, timezone)
    const [close] = await tx.insert(monthCloses).values({
      month: input.month, ...groupKey, startsAt: b.from, endsAt: b.to, timezone, total: g!.total, closedBy: actor.userId,
    }).returning({ id: monthCloses.id })
    let position = 0
    const lines = [
      ...g!.hours.map(h => ({ projectId: h.project.id, kind: 'hours' as const, description: h.project.name, billedSeconds: h.billedSeconds, sessions: h.sessions, unitAmount: h.hourlyAmount, amount: h.amount, sourceId: h.rateId })),
      ...fixed.map(f => ({ projectId: f.project.id, kind: 'fixed' as const, description: f.reason ?? '', amount: f.amount!, sourceId: null })),
      ...g!.costs.map(c => ({ projectId: c.project.id, kind: 'cost' as const, description: c.description, amount: c.amount, sourceId: c.id })),
      ...g!.bank.map(({ project, fee, ...bank }) => ({ projectId: project.id, kind: 'hour_bank' as const, description: project.name, amount: fee, sourceId: null, bank })),
    ].map(l => ({ ...l, closeId: close!.id, position: position++ }))
    if (lines.length) await tx.insert(monthCloseLines).values(lines)
    await audit(tx, actor, 'month_close.close', 'month_close', close!.id, { month: input.month, ...groupKey, total: g!.total, lines: lines.length })
    return groupDetail(actor, input.month, groupKey, tx)
  })
}

async function requireClose(tx: DbOrTx, id: string, version: number) {
  const [c] = await tx.select().from(monthCloses).where(eq(monthCloses.id, id)).for('update')
  if (!c) notFound()
  if (c!.version !== version) fail(409, 'stale')
  return c!
}
const keyOfClose = (c: typeof monthCloses.$inferSelect): GroupKey => ({ clientId: c.clientId, legalEntityId: c.legalEntityId, currency: c.currency })

/**
 * Invoices made from a close that are not cancelled (accounting-invoicing OR-9). With `lock`, held `FOR UPDATE`: they
 * are taken before the close row, in the order issuing takes them (invoice, then close), so the two never deadlock.
 */
export async function liveCloseInvoices(tx: DbOrTx, closeId: string, lock = false) {
  const q = tx.select({ id: invoices.id, status: invoices.status }).from(invoices)
    .where(and(eq(invoices.monthCloseId, closeId), eq(invoices.kind, 'invoice'), ne(invoices.status, 'cancelled'))).orderBy(asc(invoices.createdAt))
  return lock ? q.for('update') : q
}

/** An issued invoice is the close's «sent»: it cannot be reopened, unsent or re-marked by hand while it stands. */
async function refuseIssuedInvoice(tx: DbOrTx, closeId: string) {
  const issued = (await liveCloseInvoices(tx, closeId)).find(i => i.status === 'issued')
  if (issued) fail(409, 'has_invoice', { invoiceId: issued.id })
}

/**
 * POST /month-closes/{id}/reopen (people only): back to a draft; the frozen lines go, the audit keeps the totals. With an
 * issued invoice, 409 has_invoice (correct it with a credit note); a draft invoice made from it is deleted (audited).
 */
export async function reopenClose(actor: Actor, id: string, input: { version: number, reason: string }) {
  requireFinance(actor)
  const reason = input.reason?.trim()
  if (!reason) fail(400, 'reason_required')
  return getDb().transaction(async (tx) => {
    await liveCloseInvoices(tx, id, true)
    const c = await requireClose(tx, id, input.version)
    // Read again under the close's lock: nothing can be added to it any more.
    const linked = await liveCloseInvoices(tx, id, true)
    const issued = linked.find(i => i.status === 'issued')
    if (issued) fail(409, 'has_invoice', { invoiceId: issued.id })
    if (c.status === 'sent') fail(409, 'close_sent')
    await lockGroupMonth(tx, keyOfClose(c), c.month)
    // A month with an hour bank reopens only while the next one is open: its carried hours would change under it.
    const [bank] = await tx.select({ id: monthCloseLines.id }).from(monthCloseLines).where(and(eq(monthCloseLines.closeId, id), eq(monthCloseLines.kind, 'hour_bank'))).limit(1)
    if (bank && await groupClosed(tx, addMonths(c.month, 1), keyOfClose(c))) fail(409, 'next_month_closed', { month: addMonths(c.month, 1) })
    for (const draft of linked) {
      const [inv] = await tx.delete(invoices).where(and(eq(invoices.id, draft.id), eq(invoices.status, 'draft'))).returning({ legalEntityId: invoices.legalEntityId, clientId: invoices.clientId })
      if (inv) await audit(tx, actor, 'invoice.delete', 'invoice', draft.id, { ...inv, monthCloseId: id, reason: 'month_close.reopen' })
    }
    await tx.delete(monthCloses).where(eq(monthCloses.id, id))
    await audit(tx, actor, 'month_close.reopen', 'month_close', id, { month: c.month, ...keyOfClose(c), total: c.total, reason })
    return groupDetailOrEmpty(actor, c.month, keyOfClose(c), tx)
  })
}

/** Mark a locked close «sent» (audited): by hand, or by issuing its invoice. The first sending keeps its date and author. */
async function setSent(tx: DbOrTx, actor: Actor, c: typeof monthCloses.$inferSelect, ref: { externalRef: string | null, externalDate: string | null, invoiceId?: string }) {
  await tx.update(monthCloses).set({
    status: 'sent', sentAt: c.sentAt ?? new Date(), sentBy: c.sentBy ?? actor.userId,
    externalRef: ref.externalRef, externalDate: ref.externalDate,
    version: sql`${monthCloses.version} + 1`, updatedAt: new Date(),
  }).where(eq(monthCloses.id, c.id))
  await audit(tx, actor, 'month_close.sent', 'month_close', c.id, { month: c.month, ...ref })
}

/** POST /month-closes/{id}/sent: the invoice was made outside; its reference and date are optional free text. */
export async function markSent(actor: Actor, id: string, input: { version: number, externalRef?: string | null, externalDate?: string | null }) {
  requireFinance(actor)
  return getDb().transaction(async (tx) => {
    const c = await requireClose(tx, id, input.version)
    await refuseIssuedInvoice(tx, id)
    await setSent(tx, actor, c, { externalRef: input.externalRef?.trim() || null, externalDate: input.externalDate ?? null })
    return groupDetail(actor, c.month, keyOfClose(c), tx)
  })
}

/**
 * Issuing an invoice made from a close (inside the issuing transaction, accounting-invoicing OR-9): the close becomes
 * «sent» with the invoice's number and issue date, as if marked by hand. A close that no longer exists is left alone.
 */
export async function markSentByInvoice(tx: DbOrTx, actor: Actor, closeId: string, invoice: { id: string, number: string, issueDate: string }) {
  const [c] = await tx.select().from(monthCloses).where(eq(monthCloses.id, closeId)).for('update')
  if (!c) return
  await setSent(tx, actor, c, { externalRef: invoice.number, externalDate: invoice.issueDate, invoiceId: invoice.id })
}

/** DELETE /month-closes/{id}/sent: back to closed (the reference goes; the audit keeps it). */
export async function unmarkSent(actor: Actor, id: string, input: { version: number }) {
  requireFinance(actor)
  return getDb().transaction(async (tx) => {
    const c = await requireClose(tx, id, input.version)
    if (c.status !== 'sent') fail(409, 'not_sent')
    await refuseIssuedInvoice(tx, id)
    await tx.update(monthCloses).set({ status: 'closed', sentAt: null, sentBy: null, externalRef: null, externalDate: null, version: sql`${monthCloses.version} + 1`, updatedAt: new Date() })
      .where(eq(monthCloses.id, id))
    await audit(tx, actor, 'month_close.unsent', 'month_close', id, { month: c.month, externalRef: c.externalRef })
    return groupDetail(actor, c.month, keyOfClose(c), tx)
  })
}

/** After reopening, the draft may have nothing left (everything was withdrawn): an empty draft, not a 404. */
async function groupDetailOrEmpty(actor: Actor, month: string, key: GroupKey, db: DbOrTx) {
  return (await computeMonth(db, actor, month)).groups.find(x => sameKey(x.key, key)) ?? emptyGroup(month, key, await namesFor(db, [key]))
}

// ---- export (month-close 04) -------------------------------------------------------------------------------------

async function requireFrozen(actor: Actor, id: string) {
  requireFinance(actor)
  const db = getDb()
  const [c] = await db.select().from(monthCloses).where(eq(monthCloses.id, id))
  if (!c) notFound()
  return { db, close: c!, group: await groupDetail(actor, c!.month, keyOfClose(c!), db) }
}

const hoursOf = (seconds: number) => fromCents(BigInt(Math.round(seconds / 36))) // seconds → hours with 2 decimals

/** CSV of a closed month: one line per concept and project, ready to copy into the accounting software. No taxes. */
export async function closeLinesCsv(actor: Actor, id: string) {
  const { group: g } = await requireFrozen(actor, id)
  const base = [g.month, g.client.name, g.legalEntity?.name ?? '', g.currency]
  const rows = [
    ...g.hours.map(h => [...base, h.project.name, 'hours', '', h.sessions, hoursOf(h.billedSeconds), h.hourlyAmount, h.amount]),
    ...g.fixed.map(f => [...base, f.project.name, 'fixed', f.reason, '', '', '', f.amount]),
    ...g.costs.map(c => [...base, c.project.name, 'cost', c.description, '', '', '', c.amount]),
    ...g.bank.map(b => [...base, b.project.name, 'hour_bank', `included ${hoursOf(b.includedSeconds)} h; carried ${hoursOf(b.carriedSeconds)} h; used ${hoursOf(b.usedSeconds)} h; expired ${hoursOf(b.expiredSeconds)} h; over ${hoursOf(b.overSeconds)} h`, '', hoursOf(b.usedSeconds), '', b.fee]),
  ]
  return toCsv(['month', 'client', 'legal_entity', 'currency', 'project', 'kind', 'description', 'sessions', 'billed_hours', 'hourly_amount_net', 'amount_net'], rows)
}

/** CSV of a closed month in detail: each billable session with its rounding and value (they cannot change while closed). */
export async function closeDetailCsv(actor: Actor, id: string) {
  const { db, close, group: g } = await requireFrozen(actor, id)
  // The period and time zone the month was closed with: a later change of the installation's time zone moves nothing.
  const timezone = close.timezone
  const b = { from: close.startsAt, to: close.endsAt }
  const refs = [...g.hours.map(h => h.project), ...g.bank.map(x => x.project)]
  const projectIds = [...new Set(refs.map(r => r.id))]
  const visible = new Set(refs.filter(r => r.name).map(r => r.id))
  const name = new Map(refs.map(r => [r.id, r.name]))
  // Hour banks: each session's place in the balance (within the bank, over it, or partly over), from the ledger.
  const bankSessions = new Map<string, { billedSeconds: number, overSeconds: number, overCents: bigint | null, priceCents: bigint | null }>()
  for (const bk of g.bank) {
    const m = (await bankLedger(db, bk.project.id, g.month)).at(-1)
    for (const x of m?.month === g.month ? m.sessions : []) bankSessions.set(x.id, x)
  }
  const [sessions, prices, billing] = projectIds.length
    ? await Promise.all([
      db.select({ id: timeEntries.id, projectId: tasks.projectId, taskTitle: tasks.title, userName: user.name, startedAt: timeEntries.startedAt, endedAt: timeEntries.endedAt, seconds: timeEntries.durationSeconds })
        .from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).innerJoin(user, eq(user.id, timeEntries.userId))
        .where(and(inArray(tasks.projectId, projectIds), eq(timeEntries.billable, true), gte(timeEntries.startedAt, b.from), lt(timeEntries.startedAt, b.to), sql`${timeEntries.endedAt} is not null`))
        .orderBy(asc(timeEntries.startedAt)),
      db.select().from(projectHourlyRates).where(inArray(projectHourlyRates.projectId, projectIds)),
      db.select({ id: projects.id, incrementMinutes: projects.billingIncrementMinutes }).from(projects).where(inArray(projects.id, projectIds)),
    ])
    : [[], [], []]
  const rows = sessions.map((s) => {
    const date = civilDate(timezone, s.startedAt)
    const shown = visible.has(s.projectId)
    const head = [g.month, g.client.name, name.get(s.projectId) ?? '', shown ? s.taskTitle : '', shown ? s.userName : '', date, s.startedAt, s.endedAt, s.seconds]
    const inBank = bankSessions.get(s.id)
    if (inBank) {
      const place = inBank.overSeconds === 0 ? 'bank' : inBank.overSeconds === inBank.billedSeconds ? 'over' : 'bank+over'
      return [...head, inBank.billedSeconds, place, ...(inBank.overSeconds === 0 ? ['', '0.00'] : inBank.overCents == null ? ['', ''] : [fromCents(inBank.priceCents!), fromCents(inBank.overCents)])]
    }
    const ps = prices.filter(p => p.projectId === s.projectId)
    const v = accrueSession({ id: s.id, projectId: s.projectId, seconds: s.seconds ?? 0, date }, ps, { contractType: 'hourly', incrementMinutes: billing.find(x => x.id === s.projectId)!.incrementMinutes })
    return [...head, ...(v.cents == null ? ['', '', '', ''] : [v.billedSeconds, '', v.price.hourlyAmount, fromCents(v.cents)])]
  })
  return toCsv(['month', 'client', 'project', 'task', 'person', 'date', 'started_at', 'ended_at', 'duration_seconds', 'billed_seconds', 'hour_bank', 'hourly_amount_net', 'amount_net'], rows)
}
