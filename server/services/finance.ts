// Operating economics summary (v0.3.0, P12–P15). Honest numbers: unknown costs are reported as unknown with a reason
// (never 0), open sessions are provisional and stay out, no division by zero, margin is labelled an estimate.
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { budgetRevisions, costRates, directCosts, projectHourlyRates, projects, tasks, timeEntries, workAreas } from '../database/schema'
import { fromCents, toCents } from '../../shared/utils/money'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { notFound } from './errors'
import { billableSessions, summariseAccrual, type Accrued } from './hourly'
import { civilDate } from './projects'
import { requireFinance, sessionsQuery, toSession, valueSession } from './rates'
import { getSettings } from './settings'
import type { ContractType } from '../database/schema/work'
import { bankLedger } from './hour-bank'

export interface ProjectFinance {
  id: string
  name: string
  currency: string
  personal: boolean
  agreedAmount: string | null
  initialAgreedAmount: string | null
  closedSeconds: number
  openSessions: number
  labour: { cost: string, valuedSeconds: number, generalRateSeconds: number, unknown: { sessions: number, seconds: number, reasons: Record<string, number> } }
  directCosts: string
  /** Labour + direct costs that are known. With `complete: false` some labour is missing: treat as a lower bound. */
  operatingCost: string
  complete: boolean
  /** Agreed amount − known operating cost. Null when the agreed amount is unknown. An estimate, not accounting. */
  margin: string | null
  /** Agreed (or accrued, for hourly projects) / closed hours; null without amount or without closed hours. */
  effectiveHourlyRate: string | null
  contractType: ContractType
  /** Hourly projects only: accrued amount from rounded billable sessions × the price in force. */
  billing: Accrued | null
  /** Hour banks (v0.18.0): this month's balance and fee. */
  hourBank: { month: string, includedSeconds: number, carriedSeconds: number, usedSeconds: number, remainingSeconds: number, overSeconds: number, fee: string } | null
}

/** `unknownIds`, when given, collects per project the sessions without a cost (project health: what an acknowledgement silences). */
async function summarise(projectIds: string[], unknownIds?: Map<string, string[]>): Promise<ProjectFinance[]> {
  if (!projectIds.length) return []
  const db = getDb()
  const [{ timezone }, rates, rows, sessions, open, costs, budgets] = await Promise.all([
    getSettings(db),
    db.select().from(costRates),
    db.select({ id: projects.id, name: projects.name, currency: projects.currency, areaKind: workAreas.kind, contractType: projects.contractType, incrementMinutes: projects.billingIncrementMinutes }).from(projects)
      .innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(inArray(projects.id, projectIds)).orderBy(asc(projects.name)),
    sessionsQuery(db).where(and(inArray(tasks.projectId, projectIds), isNotNull(timeEntries.endedAt))),
    db.select({ projectId: tasks.projectId, n: sql<number>`count(*)::int` }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(and(inArray(tasks.projectId, projectIds), isNull(timeEntries.endedAt))).groupBy(tasks.projectId),
    db.select({ projectId: directCosts.projectId, amount: directCosts.amount }).from(directCosts)
      .where(and(inArray(directCosts.projectId, projectIds), isNull(directCosts.deletedAt))),
    db.select({ projectId: budgetRevisions.projectId, revision: budgetRevisions.revision, agreedAmount: budgetRevisions.agreedAmount })
      .from(budgetRevisions).where(inArray(budgetRevisions.projectId, projectIds)).orderBy(asc(budgetRevisions.revision)),
  ])
  const valued = sessions.map(toSession(timezone))
  const hourlyIds = rows.filter(r => r.contractType === 'hourly' && r.areaKind === 'business').map(r => r.id)
  const [prices, billable] = hourlyIds.length
    ? await Promise.all([db.select().from(projectHourlyRates).where(inArray(projectHourlyRates.projectId, hourlyIds)), billableSessions(db, hourlyIds, timezone)])
    : [[], []]
  const today = civilDate(timezone)
  const banks = new Map<string, ProjectFinance['hourBank']>()
  for (const r of rows.filter(x => x.contractType === 'hour_bank' && x.areaKind === 'business')) {
    const m = (await bankLedger(db, r.id, today.slice(0, 7))).at(-1)
    if (m?.month === today.slice(0, 7)) banks.set(r.id, { month: m.month, includedSeconds: m.includedSeconds, carriedSeconds: m.carriedSeconds, usedSeconds: m.usedSeconds, remainingSeconds: m.remainingSeconds, overSeconds: m.overSeconds, fee: m.fee })
  }

  return rows.map((p) => {
    let labour = 0n
    let closedSeconds = 0
    let valuedSeconds = 0
    let generalRateSeconds = 0
    const unknown = { sessions: 0, seconds: 0, reasons: {} as Record<string, number> }
    for (const s of valued.filter(x => x.projectId === p.id)) {
      closedSeconds += s.seconds ?? 0
      const v = valueSession(s, rates)
      if (v.cents == null) {
        unknown.sessions++
        unknown.seconds += s.seconds ?? 0
        unknown.reasons[v.reason] = (unknown.reasons[v.reason] ?? 0) + 1
        if (unknownIds) unknownIds.set(p.id, [...(unknownIds.get(p.id) ?? []), s.id])
        continue
      }
      labour += v.cents
      valuedSeconds += s.seconds ?? 0
      if (v.general) generalRateSeconds += s.seconds ?? 0
    }
    const direct = costs.filter(c => c.projectId === p.id).reduce((sum, c) => sum + toCents(c.amount), 0n)
    const revs = budgets.filter(b => b.projectId === p.id)
    const agreed = revs.at(-1)?.agreedAmount ?? null
    const operating = labour + direct
    const billing = hourlyIds.includes(p.id)
      ? summariseAccrual(billable.filter(b => b.projectId === p.id), prices.filter(x => x.projectId === p.id), { contractType: 'hourly', incrementMinutes: p.incrementMinutes }, today)
      : null
    // Hourly: the income is what has accrued (an agreed amount, if any, is ignored for the margin).
    const income = billing ? toCents(billing.accrued) : agreed == null ? null : toCents(agreed)
    const effective = income != null && closedSeconds > 0 ? (income * 3600n * 2n + BigInt(closedSeconds)) / (BigInt(closedSeconds) * 2n) : null
    return {
      id: p.id, name: p.name, currency: p.currency, personal: p.areaKind === 'personal',
      agreedAmount: agreed, initialAgreedAmount: revs[0]?.agreedAmount ?? null,
      closedSeconds, openSessions: open.find(o => o.projectId === p.id)?.n ?? 0,
      labour: { cost: fromCents(labour), valuedSeconds, generalRateSeconds, unknown },
      directCosts: fromCents(direct),
      operatingCost: fromCents(operating),
      complete: unknown.sessions === 0 && (billing?.unpriced.sessions ?? 0) === 0,
      margin: income == null ? null : fromCents(income - operating),
      effectiveHourlyRate: effective == null ? null : fromCents(effective),
      contractType: p.contractType, billing, hourBank: banks.get(p.id) ?? null,
    }
  })
}

/** Finance summary of one visible project. Finance permission required; visibility still applies (404). */
export async function projectFinance(actor: Actor, projectId: string) {
  requireFinance(actor)
  const [p] = await getDb().select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), projectVisible(actor)))
  if (!p) notFound()
  return (await summarise([projectId]))[0]!
}

/** `projectFinance` plus the ids of its sessions without a cost (internal: never in a response). */
export async function projectFinanceWithUnknown(actor: Actor, projectId: string) {
  requireFinance(actor)
  const [p] = await getDb().select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), projectVisible(actor)))
  if (!p) notFound()
  const ids = new Map<string, string[]>()
  const finance = (await summarise([projectId], ids))[0]!
  return { finance, unknownSessionIds: ids.get(projectId) ?? [] }
}

/** Every visible business project, plus totals per currency (no conversion). */
export async function financeOverview(actor: Actor) {
  requireFinance(actor)
  const ids = (await getDb().select({ id: projects.id }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(and(projectVisible(actor), eq(workAreas.kind, 'business')))).map(r => r.id)
  const list = await summarise(ids)
  const byCurrency = new Map<string, { agreed: bigint, accrued: bigint, cost: bigint, margin: bigint, complete: boolean, unknownAmounts: number }>()
  for (const p of list) {
    const t = byCurrency.get(p.currency) ?? { agreed: 0n, accrued: 0n, cost: 0n, margin: 0n, complete: true, unknownAmounts: 0 }
    if (p.billing) {
      t.accrued += toCents(p.billing.accrued)
      t.margin += toCents(p.margin!)
    }
    else if (p.agreedAmount == null) t.unknownAmounts++
    else {
      t.agreed += toCents(p.agreedAmount)
      t.margin += toCents(p.margin!)
    }
    t.cost += toCents(p.operatingCost)
    t.complete &&= p.complete
    byCurrency.set(p.currency, t)
  }
  return {
    projects: list,
    totals: [...byCurrency].map(([currency, t]) => ({
      currency, agreedAmount: fromCents(t.agreed), accruedAmount: fromCents(t.accrued), operatingCost: fromCents(t.cost), margin: fromCents(t.margin), complete: t.complete, unknownAmounts: t.unknownAmounts,
    })),
  }
}
