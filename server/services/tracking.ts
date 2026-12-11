// Project tracking (visual-redesign 03, OR-3): the «Seguiment» tab in one read — the hours counter against the budget
// (closed sessions + the ones running now), the weekly accumulation, who put the hours in, the budget in force and its
// history — and the one write that changes the budget («Canvia el pressupost»). Amounts, prices and reasons only with
// the finance permission. Hours are never turned into progress.
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { budgetRevisions, projectHourlyRates, projects, tasks, timeEntries, user, workAreas } from '../database/schema'
import { costCents, fromCents, toCents } from '../../shared/utils/money'
import { addDays } from '../../shared/utils/tz'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { HOURS_LIMIT_PERCENT, HOURS_WARN_PERCENT } from './health/signals'
import { billableSessions, priceOn, summariseAccrual } from './hourly'
import { onceByKey } from './idempotency'
import { assertBillingOpen } from './month-lock'
import { inheritedPrice } from './prices'
import { civilDate } from './projects'
import { getSettings } from './settings'

/** Weeks shown in the accumulation: the latest ones; anything older is folded into the first point. */
export const TRACKING_WEEKS = 26

const minutes = (seconds: number) => Math.floor(seconds / 60)
/** Monday of the civil date's ISO week. */
function weekStart(date: string) {
  const d = new Date(`${date}T00:00:00Z`)
  return addDays(date, -((d.getUTCDay() + 6) % 7))
}
/** Price × hours, in cents, exact. */
const amountFor = (hourlyAmount: string, budgetMinutes: number) => fromCents(costCents(toCents(hourlyAmount), budgetMinutes * 60))

async function loadProject(actor: Actor, db: DbOrTx, projectId: string) {
  const [p] = await db.select({
    id: projects.id, version: projects.version, contractType: projects.contractType, currency: projects.currency, clientId: projects.clientId,
    startDate: projects.startDate, dueDate: projects.dueDate, createdAt: projects.createdAt, incrementMinutes: projects.billingIncrementMinutes,
    areaKind: workAreas.kind,
  }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(and(eq(projects.id, projectId), projectVisible(actor)))
  return p ?? notFound()
}

const revisionsOf = (db: DbOrTx, projectId: string) => db.select({
  id: budgetRevisions.id, revision: budgetRevisions.revision, agreedAmount: budgetRevisions.agreedAmount, budgetMinutes: budgetRevisions.budgetMinutes,
  effectiveDate: budgetRevisions.effectiveDate, reason: budgetRevisions.reason, createdAt: budgetRevisions.createdAt, createdByName: user.name,
}).from(budgetRevisions).innerJoin(user, eq(user.id, budgetRevisions.createdBy))
  .where(eq(budgetRevisions.projectId, projectId)).orderBy(asc(budgetRevisions.revision))

const pricesOf = (db: DbOrTx, projectId: string) => db.select().from(projectHourlyRates)
  .where(eq(projectHourlyRates.projectId, projectId)).orderBy(asc(projectHourlyRates.validFrom))

const hasSessions = async (db: DbOrTx, projectId: string) => (await db.select({ one: sql`1` }).from(timeEntries)
  .innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).where(eq(tasks.projectId, projectId)).limit(1)).length > 0

/** GET /projects/{id}/tracking. */
export async function getProjectTracking(actor: Actor, projectId: string) {
  const db = getDb()
  const p = await loadProject(actor, db, projectId)
  const { timezone } = await getSettings(db)
  const today = civilDate(timezone)
  const local = sql`(${timeEntries.startedAt} at time zone ${timezone})::date`
  const seconds = sql<number>`coalesce(sum(coalesce(${timeEntries.durationSeconds}, extract(epoch from (now() - ${timeEntries.startedAt}))::int)), 0)::int`
  const [revisions, prices, people, weekly, [open]] = await Promise.all([
    revisionsOf(db, projectId),
    pricesOf(db, projectId),
    db.select({
      userId: user.id, name: user.name, seconds,
      running: sql<boolean>`bool_or(${timeEntries.endedAt} is null)`,
    }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).innerJoin(user, eq(user.id, timeEntries.userId))
      .where(eq(tasks.projectId, projectId)).groupBy(user.id, user.name),
    db.select({ day: sql<string>`${local}::text`, seconds }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(eq(tasks.projectId, projectId)).groupBy(sql`1`),
    db.select({ seconds }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(and(eq(tasks.projectId, projectId), isNull(timeEntries.endedAt))),
  ])

  const totalSeconds = people.reduce((n, r) => n + r.seconds, 0)
  const openSeconds = open?.seconds ?? 0
  const current = revisions.at(-1) ?? null
  const budgetMinutes = current?.budgetMinutes && current.budgetMinutes > 0 ? current.budgetMinutes : null
  const usedMinutes = minutes(totalSeconds)
  const percent = budgetMinutes ? (Math.floor((totalSeconds / 60 / budgetMinutes) * 1000) / 10).toFixed(1) : null
  const level = percent == null ? null : Number(percent) >= HOURS_LIMIT_PERCENT ? 'off_track' : Number(percent) >= HOURS_WARN_PERCENT ? 'at_risk' : 'ok'

  // Weekly accumulation from the project's first week (start, first session or creation) to this week.
  const firstDay = [p.startDate, weekly.map(w => w.day).sort()[0], civilDate(timezone, p.createdAt)].filter((d): d is string => !!d && d <= today).sort()[0] ?? today
  const perWeek = new Map<string, number>()
  for (const w of weekly) perWeek.set(weekStart(w.day), (perWeek.get(weekStart(w.day)) ?? 0) + w.seconds)
  const weeks: { weekStart: string, minutes: number, cumulativeMinutes: number }[] = []
  let acc = 0
  for (let w = weekStart(firstDay); w <= weekStart(today); w = addDays(w, 7)) {
    const s = perWeek.get(w) ?? 0
    acc += s
    weeks.push({ weekStart: w, minutes: minutes(s), cumulativeMinutes: minutes(acc) })
  }
  // Sessions dated in the future (planned by hand) still count in the total: fold them into the last week.
  if (weeks.length) weeks.at(-1)!.cumulativeMinutes = usedMinutes
  const shown = weeks.length > TRACKING_WEEKS ? weeks.slice(-TRACKING_WEEKS) : weeks

  const finance = actor.canViewFinance
  const priceToday = priceOn(prices, today)
  const history = revisions.map(r => ({
    revision: r.revision, budgetMinutes: r.budgetMinutes, effectiveDate: r.effectiveDate, createdAt: r.createdAt.toISOString(),
    createdByName: r.createdByName, current: r === current,
    ...(finance ? { agreedAmount: r.agreedAmount, hourlyAmount: priceOn(prices, r.effectiveDate)?.hourlyAmount ?? null, reason: r.reason === 'initial' ? null : r.reason } : {}),
  }))
  // Without finance, consecutive versions with the same hours say nothing new: only the newest of each run stays.
  const visibleHistory = finance ? history : history.filter((h, i) => i === history.length - 1 || history[i + 1]!.budgetMinutes !== h.budgetMinutes)

  let money = null
  if (finance) {
    const inherited = p.contractType === 'fixed_price' ? null : await inheritedPrice(db, p.clientId, today, p.currency)
    const accrued = p.contractType === 'hourly'
      ? summariseAccrual(await billableSessions(db, [projectId], timezone), prices, { contractType: p.contractType, incrementMinutes: p.incrementMinutes }, today)
      : null
    money = {
      hourlyAmount: priceToday?.hourlyAmount ?? null,
      inheritedFrom: priceToday?.inheritedFrom ?? null,
      // Per hores the budget is hours × price; the other contracts carry their agreed amount.
      agreedAmount: p.contractType === 'hourly'
        ? (priceToday && budgetMinutes ? amountFor(priceToday.hourlyAmount, budgetMinutes) : null)
        : current?.agreedAmount ?? null,
      accrued: accrued?.accrued ?? null,
      unpricedMinutes: accrued ? minutes(accrued.unpriced.seconds) : 0,
      /** What the project would inherit today (client, else company), to offer «Aplica 50 €/h». */
      available: inherited && inherited.hourlyAmount !== priceToday?.hourlyAmount ? inherited : null,
    }
  }

  return {
    projectId, version: p.version, contractType: p.contractType, currency: p.currency, today, startDate: p.startDate, dueDate: p.dueDate,
    counter: {
      usedMinutes, runningMinutes: minutes(openSeconds), budgetMinutes,
      warnMinutes: budgetMinutes ? Math.ceil((budgetMinutes * HOURS_WARN_PERCENT) / 100) : null, percent, level,
    },
    weeks: shown,
    people: people.map(r => ({ userId: r.userId, name: r.name, minutes: minutes(r.seconds), running: !!r.running }))
      .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name)),
    budget: current ? { revision: current.revision, budgetMinutes: current.budgetMinutes, effectiveDate: current.effectiveDate } : null,
    hasSessions: totalSeconds > 0 || people.length > 0,
    history: visibleHistory,
    money,
  }
}

export interface BudgetChange {
  version: number
  /** Switch between «Per hores» and «Preu tancat» (changes the contract type). Not for hour banks. */
  mode?: 'hourly' | 'fixed_price'
  budgetMinutes: number | null
  /** Per hores: the price from today (`null` = no price). Omitted = keep the one in force. */
  hourlyAmount?: string | null
  /** Preu tancat (and hour banks): the agreed amount. Per hores: computed, never sent. */
  agreedAmount?: string | null
  /** Required once the project has sessions (a new revision); before that the revision in force is corrected. */
  reason?: string | null
}

/** PUT /projects/{id}/budget: «Canvia el pressupost». */
export async function changeBudget(actor: Actor, projectId: string, input: BudgetChange, key?: string) {
  if (!actor.canViewFinance) fail(403, 'finance_forbidden')
  const { timezone } = await getSettings()
  const today = civilDate(timezone)
  return onceByKey(actor.userId, key, `budget.change:${projectId}`, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`whitespring.hourly:${projectId}`}))`)
    const p = await loadProject(actor, tx, projectId)
    if (p.version !== input.version) fail(409, 'stale')
    const mode = input.mode ?? p.contractType
    if (input.mode && p.contractType === 'hour_bank') fail(409, 'not_hourly')
    if (mode !== 'fixed_price' && p.areaKind === 'personal') fail(409, 'not_hourly')
    const [revisions, prices, worked] = await Promise.all([revisionsOf(tx, projectId), pricesOf(tx, projectId), hasSessions(tx, projectId)])
    const current = revisions.at(-1)
    const priceNow = priceOn(prices, today)
    const price = mode === 'hourly' ? (input.hourlyAmount === undefined ? priceNow?.hourlyAmount ?? null : input.hourlyAmount) : priceNow?.hourlyAmount ?? null
    const budgetMinutes = input.budgetMinutes
    const agreedAmount = mode === 'hourly'
      ? (price != null && budgetMinutes != null ? amountFor(price, budgetMinutes) : null)
      : input.agreedAmount === undefined ? current?.agreedAmount ?? null : input.agreedAmount

    // Per hores the amount follows from hours × price (older revisions may not carry it): hours and price decide.
    const same = mode === p.contractType && (current?.budgetMinutes ?? null) === budgetMinutes
      && (mode === 'hourly' ? (priceNow?.hourlyAmount ?? null) === price : (current?.agreedAmount ?? null) === agreedAmount)
    if (same) return { unchanged: true, revision: current?.revision ?? null, version: p.version }

    const reason = input.reason?.trim() || null
    if (worked && !reason) fail(400, 'reason_required')

    if (mode !== p.contractType) {
      if (worked) await assertBillingOpen(tx, projectId)
      await tx.update(projects).set({ contractType: mode }).where(eq(projects.id, projectId))
    }
    // The price: from today, never revaluing a past session. Before any session, the open period is corrected.
    if (mode === 'hourly' && price !== (priceNow?.hourlyAmount ?? null)) {
      if (price == null) fail(400, 'validation_error')
      const bump = { version: sql`${projectHourlyRates.version} + 1`, updatedAt: new Date() }
      if (priceNow && (priceNow.validFrom === today || (!worked && priceNow.validTo == null))) {
        await tx.update(projectHourlyRates).set({ hourlyAmount: price, inheritedFrom: null, ...bump }).where(eq(projectHourlyRates.id, priceNow.id))
      }
      else {
        if (priceNow) await tx.update(projectHourlyRates).set({ validTo: addDays(today, -1), ...bump }).where(eq(projectHourlyRates.id, priceNow.id))
        // Up to where the period in force ended, or the day before a later one planned by hand.
        const next = prices.find(x => x.validFrom > today)
        const validTo = priceNow ? priceNow.validTo : next ? addDays(next.validFrom, -1) : null
        await tx.insert(projectHourlyRates).values({ projectId, hourlyAmount: price, validFrom: today, validTo, createdBy: actor.userId })
      }
    }

    let revision: number
    if (!worked && current) {
      await tx.update(budgetRevisions).set({ budgetMinutes, agreedAmount, updatedAt: new Date() }).where(eq(budgetRevisions.id, current.id))
      revision = current.revision
    }
    else {
      revision = (current?.revision ?? 0) + 1
      await tx.insert(budgetRevisions).values({
        projectId, revision, budgetMinutes, agreedAmount, effectiveDate: revision === 1 ? p.startDate ?? today : today,
        reason: revision === 1 ? 'initial' : reason, createdBy: actor.userId,
      })
    }
    const [bumped] = await tx.update(projects).set({ version: sql`${projects.version} + 1`, updatedAt: new Date() })
      .where(eq(projects.id, projectId)).returning({ version: projects.version })
    await audit(tx, actor, worked || !current ? 'budget.revise' : 'budget.update', 'project', projectId, {
      revision, mode: [p.contractType, mode], budgetMinutes: [current?.budgetMinutes ?? null, budgetMinutes],
      agreedAmountChanged: (current?.agreedAmount ?? null) !== agreedAmount, priceChanged: price !== (priceNow?.hourlyAmount ?? null),
    })
    return { unchanged: false, revision, version: bumped!.version }
  })
}

