// Hour banks (v0.18.0, hour-bank 02–05): a project contract with hours included each month for a fixed fee. Terms go
// by months — a change applies from a month on and never touches earlier ones — and the bank runs from its first
// terms to `projects.hour_bank_end_month`. Unused hours carry over one month (spent first); hours over the bank are
// billed at the project's hourly price. Changing terms is finance-only, audited, and agents propose it; a closed
// month is never touched (409 `period_locked`).
import { and, asc, eq, gt, gte, isNotNull, lt, sql } from 'drizzle-orm'
import { getDb, inTurn, type DbOrTx } from '../database'
import { hourBankTerms, monthCloseLines, monthCloses, projectHourlyRates, projects, tasks, timeEntries, user, workAreas } from '../database/schema'
import { costCents, fromCents, toCents } from '../../shared/utils/money'
import { addDays, addMonths, fromZoned, isMonth, toZoned } from '../../shared/utils/tz'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { billedSeconds, priceOn } from './hourly'
import { assertPeriodOpen } from './month-lock'
import { requireFinance } from './rates'
import { getSettings } from './settings'

const lastDay = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1)

async function loadBank(actor: Actor, db: DbOrTx, projectId: string, lock = false) {
  const q = db.select({ id: projects.id, contractType: projects.contractType, endMonth: projects.hourBankEndMonth, version: projects.version, kind: workAreas.kind })
    .from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(and(eq(projects.id, projectId), projectVisible(actor)))
  const [p] = lock ? await q.for('update', { of: projects }) : await q
  if (!p) notFound()
  if (p!.contractType !== 'hour_bank') fail(409, 'not_hour_bank')
  return p!
}

export async function termsOf(db: DbOrTx, projectId: string) {
  return db.select({
    id: hourBankTerms.id, validFrom: hourBankTerms.validFrom, includedMinutes: hourBankTerms.includedMinutes, monthlyFee: hourBankTerms.monthlyFee,
    reason: hourBankTerms.reason, createdAt: hourBankTerms.createdAt, createdById: hourBankTerms.createdBy, createdByName: user.name,
  }).from(hourBankTerms).innerJoin(user, eq(user.id, hourBankTerms.createdBy)).where(eq(hourBankTerms.projectId, projectId)).orderBy(asc(hourBankTerms.validFrom))
}

/** The terms and the end, as the API shows them: the fee only with the finance permission. */
async function view(actor: Actor, db: DbOrTx, projectId: string) {
  const [terms, [p]] = await Promise.all([
    termsOf(db, projectId),
    db.select({ endMonth: projects.hourBankEndMonth, version: projects.version }).from(projects).where(eq(projects.id, projectId)),
  ])
  return {
    endMonth: p!.endMonth, version: p!.version,
    terms: terms.map(t => ({
      id: t.id, validFrom: t.validFrom, includedMinutes: t.includedMinutes, reason: t.reason, createdAt: t.createdAt.toISOString(),
      createdBy: { id: t.createdById, name: t.createdByName }, ...(actor.canViewFinance ? { monthlyFee: t.monthlyFee } : {}),
    })),
  }
}

export interface TermsInput { validFrom: string, includedMinutes: number, monthlyFee: string, reason: string }

/** POST /projects/{id}/hour-bank/terms: terms from a month on (the same month again replaces them). */
export async function setTerms(actor: Actor, projectId: string, input: TermsInput, key?: string) {
  requireFinance(actor)
  if (!isMonth(input.validFrom)) fail(400, 'invalid_month')
  const reason = input.reason?.trim()
  if (!reason) fail(400, 'reason_required')
  return onceByKey(actor.userId, key, `hour_bank.terms:${projectId}:${input.validFrom}`, async (tx) => {
    const p = await loadBank(actor, tx, projectId, true)
    if (p.endMonth && input.validFrom > p.endMonth) fail(400, 'after_end')
    // These terms rule from `validFrom` until the next row: none of those months may be closed.
    const [next] = await tx.select({ validFrom: hourBankTerms.validFrom }).from(hourBankTerms)
      .where(and(eq(hourBankTerms.projectId, projectId), gt(hourBankTerms.validFrom, input.validFrom))).orderBy(asc(hourBankTerms.validFrom)).limit(1)
    await assertPeriodOpen(tx, projectId, [{ validFrom: `${input.validFrom}-01`, validTo: next ? lastDay(addMonths(next.validFrom, -1)) : null }])
    const [before] = await tx.select().from(hourBankTerms).where(and(eq(hourBankTerms.projectId, projectId), eq(hourBankTerms.validFrom, input.validFrom)))
    await tx.insert(hourBankTerms).values({ projectId, validFrom: input.validFrom, includedMinutes: input.includedMinutes, monthlyFee: input.monthlyFee, reason, createdBy: actor.userId })
      .onConflictDoUpdate({ target: [hourBankTerms.projectId, hourBankTerms.validFrom], set: { includedMinutes: input.includedMinutes, monthlyFee: input.monthlyFee, reason, createdBy: actor.userId, updatedAt: new Date() } })
    await audit(tx, actor, 'hour_bank.terms', 'project', projectId, {
      validFrom: input.validFrom, includedMinutes: input.includedMinutes, monthlyFee: input.monthlyFee, reason,
      ...(before ? { before: { includedMinutes: before.includedMinutes, monthlyFee: before.monthlyFee } } : {}),
    })
    return view(actor, tx, projectId)
  })
}

/** PATCH /projects/{id}/hour-bank: the last month the bank covers (null = no end). */
export async function setEnd(actor: Actor, projectId: string, input: { endMonth: string | null, version: number }) {
  requireFinance(actor)
  if (input.endMonth != null && !isMonth(input.endMonth)) fail(400, 'invalid_month')
  return getDb().transaction(async (tx) => {
    const p = await loadBank(actor, tx, projectId, true)
    if (p.version !== input.version) fail(409, 'stale')
    const terms = await termsOf(tx, projectId)
    if (input.endMonth && terms.length && input.endMonth < terms[0]!.validFrom) fail(400, 'before_start')
    if (input.endMonth && terms.some(t => t.validFrom > input.endMonth!)) fail(400, 'terms_after_end')
    // The months between the old end and the new one change side: none of them may be closed.
    const [a, b] = [p.endMonth, input.endMonth]
    if (a !== b) {
      const from = a == null ? b! : b == null ? a : (a < b ? a : b)
      const to = a == null || b == null ? null : (a < b ? b : a)
      await assertPeriodOpen(tx, projectId, [{ validFrom: `${addMonths(from, 1)}-01`, validTo: to ? lastDay(to) : null }])
    }
    await tx.update(projects).set({ hourBankEndMonth: input.endMonth, version: sql`${projects.version} + 1`, updatedAt: new Date() }).where(eq(projects.id, projectId))
    await audit(tx, actor, 'hour_bank.end', 'project', projectId, { before: p.endMonth, after: input.endMonth })
    return view(actor, tx, projectId)
  })
}

/** The terms of a bank and its end (used by the reading routes of OR-2). */
export async function hourBankTermsView(actor: Actor, projectId: string) {
  const db = getDb()
  await loadBank(actor, db, projectId)
  return view(actor, db, projectId)
}

// ---- the balance (hour-bank 03) ------------------------------------------------------------------------------------

export interface BankSession { id: string, seconds: number, date: string, priceCents: bigint | null }
export interface BankBalance { includedSeconds: number, carriedSeconds: number, usedSeconds: number, expiredSeconds: number, overSeconds: number }
export interface BankMonth extends BankBalance {
  month: string
  remainingSeconds: number
  /** Per session (in start order): billed seconds over the bank, and their value (null without a price that day). */
  sessions: { id: string, billedSeconds: number, overSeconds: number, overCents: bigint | null, priceCents: bigint | null }[]
}

/** What was left of the month's own included hours, from its balance (carried hours are spent first). */
export function unusedIncluded(b: BankBalance) {
  const fromCarried = Math.min(b.carriedSeconds, b.usedSeconds)
  return b.includedSeconds - Math.min(b.includedSeconds, b.usedSeconds - fromCarried)
}

/**
 * Pure: the balance of one month. `carried` is what the previous month left of its own included hours (it may only be
 * used this month); sessions spend carried hours first, then the month's, then go over. Each session is rounded up to
 * the increment; a session that crosses the limit counts its part beyond it as over.
 */
export function bankMonth(month: string, includedSeconds: number, carriedSeconds: number, sessions: BankSession[], incrementMinutes: number): BankMonth {
  let used = 0
  const limit = carriedSeconds + includedSeconds
  const out: BankMonth['sessions'] = []
  for (const s of sessions) {
    const billed = billedSeconds(s.seconds, incrementMinutes)
    const over = Math.max(0, used + billed - Math.max(limit, used))
    used += billed
    out.push({ id: s.id, billedSeconds: billed, overSeconds: over, overCents: over === 0 ? 0n : s.priceCents == null ? null : costCents(s.priceCents, over), priceCents: s.priceCents })
  }
  const balance = { includedSeconds, carriedSeconds, usedSeconds: used, expiredSeconds: Math.max(0, carriedSeconds - used), overSeconds: Math.max(0, used - limit) }
  return { month, ...balance, remainingSeconds: Math.max(0, limit - used), sessions: out }
}

/** The terms in force in a month (null outside the bank). */
export function termsFor<T extends { validFrom: string }>(terms: T[], endMonth: string | null, month: string) {
  if (endMonth && month > endMonth) return null
  return [...terms].reverse().find(t => t.validFrom <= month) ?? null
}

/**
 * The bank month by month, from its first month up to `upto` (inclusive): a closed month's balance is the frozen one
 * stored with its close (its carried hours never change below it); open months are computed from their sessions.
 */
export async function bankLedger(db: DbOrTx, projectId: string, upto: string) {
  const [p] = await db.select({ endMonth: projects.hourBankEndMonth, incrementMinutes: projects.billingIncrementMinutes, clientId: projects.clientId })
    .from(projects).where(eq(projects.id, projectId))
  const terms = await termsOf(db, projectId)
  if (!p || !terms.length) return []
  const { timezone } = await getSettings(db)
  const first = terms[0]!.validFrom
  const last = p.endMonth && p.endMonth < upto ? p.endMonth : upto
  if (last < first) return []
  const from = fromZoned(`${first}-01`, 0, timezone)
  const to = fromZoned(`${addMonths(last, 1)}-01`, 0, timezone)
  const [sessions, prices, frozen] = await inTurn([
    db.select({ id: timeEntries.id, seconds: timeEntries.durationSeconds, startedAt: timeEntries.startedAt }).from(timeEntries)
      .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(and(eq(tasks.projectId, projectId), eq(timeEntries.billable, true), isNotNull(timeEntries.endedAt), gte(timeEntries.startedAt, from), lt(timeEntries.startedAt, to)))
      .orderBy(asc(timeEntries.startedAt), asc(timeEntries.id)),
    db.select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, projectId)),
    db.select({ month: monthCloses.month, bank: monthCloseLines.bank }).from(monthCloseLines).innerJoin(monthCloses, eq(monthCloses.id, monthCloseLines.closeId))
      .where(and(eq(monthCloseLines.projectId, projectId), eq(monthCloseLines.kind, 'hour_bank'))),
  ])
  const frozenOf = new Map(frozen.filter(f => f.bank).map(f => [f.month, f.bank!]))
  const byMonth = new Map<string, BankSession[]>()
  for (const s of sessions) {
    const date = toZoned(s.startedAt, timezone).date
    const price = priceOn(prices, date)
    const list = byMonth.get(date.slice(0, 7)) ?? []
    list.push({ id: s.id, seconds: s.seconds ?? 0, date, priceCents: price ? toCents(price.hourlyAmount) : null })
    byMonth.set(date.slice(0, 7), list)
  }
  const out: (BankMonth & { closed: boolean, fee: string })[] = []
  let carried = 0
  for (let m = first; m <= last; m = addMonths(m, 1)) {
    const t = termsFor(terms, p.endMonth, m)!
    const frozenBalance = frozenOf.get(m)
    const computed = bankMonth(m, t.includedMinutes * 60, carried, byMonth.get(m) ?? [], p.incrementMinutes)
    const month = frozenBalance
      ? { ...computed, ...frozenBalance, remainingSeconds: Math.max(0, frozenBalance.carriedSeconds + frozenBalance.includedSeconds - frozenBalance.usedSeconds) }
      : computed
    out.push({ ...month, closed: !!frozenBalance, fee: t.monthlyFee })
    carried = unusedIncluded(month)
  }
  return out
}

/** GET /projects/{id}/hour-bank: terms, end and the last 7 months (this one and 6 before), as the reader may see them. */
export async function getHourBank(actor: Actor, projectId: string, now = new Date()) {
  const db = getDb()
  await loadBank(actor, db, projectId)
  const { timezone } = await getSettings(db)
  const current = toZoned(now, timezone).date.slice(0, 7)
  const [v, ledger] = await Promise.all([view(actor, db, projectId), bankLedger(db, projectId, current)])
  const months = ledger.slice(-7).reverse().map(m => ({
    month: m.month, includedSeconds: m.includedSeconds, carriedSeconds: m.carriedSeconds, usedSeconds: m.usedSeconds,
    expiredSeconds: m.expiredSeconds, overSeconds: m.overSeconds, remainingSeconds: m.remainingSeconds, closed: m.closed,
    ...(actor.canViewFinance ? overView(m) : {}),
  }))
  return { ...v, months }
}

/** The fee and the value of the hours over the bank (finance permission only). */
function overView(m: BankMonth & { fee: string }) {
  const unpriced = m.sessions.some(s => s.overSeconds > 0 && s.overCents == null)
  const cents = m.sessions.reduce((n, s) => n + (s.overCents ?? 0n), 0n)
  return { fee: m.fee, overAmount: fromCents(cents), complete: !unpriced }
}

/** The running timer's bank: what is left this month (closed sessions; the browser takes the running one off). */
export async function timerBank(db: DbOrTx, projectId: string, now = new Date()) {
  const [p] = await db.select({ contractType: projects.contractType }).from(projects).where(eq(projects.id, projectId))
  if (p?.contractType !== 'hour_bank') return null
  const { timezone } = await getSettings(db)
  const month = toZoned(now, timezone).date.slice(0, 7)
  const m = (await bankLedger(db, projectId, month)).at(-1)
  if (!m || m.month !== month) return null
  return { month, remainingSeconds: m.remainingSeconds, overSeconds: m.overSeconds }
}
