// The client record's overview (v0.38.0 visual-redesign OR-12): everything the header and the tabs need, derived on the
// server — the stage path with its days, the open steps (the first is the next one), the offers in three stacks («per
// preparar», «obertes», «tancades») with the service's payment plan, the projects with their progress, and the billing
// totals. Internal only. Amounts only with the finance permission (offers) or the accounting flag (billing); projects
// only the ones the actor sees, so a private area never shows through a count.
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { clientAccounts, clientContacts, invoices, plannedProjects, projects, projectTemplatePayments, projectTemplates, user } from '../../database/schema'
import type { Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { paymentState } from '../accounting/payments'
import { fail, notFound } from '../errors'
import { paymentsView } from '../project-payments'
import { canSeeTemplate } from '../templates/templates'
import { fromCents, toCents } from '../../../shared/utils/money'
import { daysInStage } from './board'
import { localNow, listSteps } from './next-steps'
import { plannedView, viewContextFor } from './planned-projects'

const MAIN = ['prospect', 'talking', 'proposal_sent', 'active'] as const

/** The four main stages, done up to the current one; a paused or lost client is off that road: one entry. */
export function stagePath(stage: string) {
  const at = (MAIN as readonly string[]).indexOf(stage)
  if (at < 0) return [{ stage, state: 'current' as const }]
  return MAIN.map((s, i) => ({ stage: s as string, state: i < at ? 'done' as const : i === at ? 'current' as const : 'todo' as const }))
}

/** Shares of `amount` by percent (3 decimals), in exact cents; the last share takes the rounding. */
export function splitByPercent(amount: string, percents: string[]) {
  const total = toCents(amount)
  const parts = percents.map(p => (total * BigInt(Math.round(Number(p) * 1000))) / 100_000n)
  if (parts.length) parts[parts.length - 1] = total - parts.slice(0, -1).reduce((a, b) => a + b, 0n)
  return parts.map(fromCents)
}

export async function getClientOverview(actor: Actor, clientId: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const db = getDb()
  const [c] = await db.select({
    id: clientAccounts.id, name: clientAccounts.name, status: clientAccounts.status, stage: clientAccounts.stage, stageChangedAt: clientAccounts.stageChangedAt,
    lostReason: clientAccounts.lostReason, lostNote: clientAccounts.lostNote, version: clientAccounts.version, salesOwnerId: clientAccounts.salesOwnerId, salesOwnerName: user.name,
  }).from(clientAccounts).leftJoin(user, eq(user.id, clientAccounts.salesOwnerId)).where(eq(clientAccounts.id, clientId))
  if (!c) notFound()
  const client = c!
  const { date: today } = await localNow()

  const [contact] = await db.select({ name: clientContacts.name, role: clientContacts.role, phone: clientContacts.phone, email: clientContacts.email })
    .from(clientContacts).where(eq(clientContacts.clientId, clientId)).orderBy(asc(clientContacts.createdAt), asc(clientContacts.name)).limit(1)

  // Projects the actor sees (never archived), with progress = done of the not cancelled tasks (never hours).
  const prows = await db.select({
    id: projects.id, name: projects.name, status: projects.status, startDate: projects.startDate, dueDate: projects.dueDate, needsPreparation: projects.needsPreparation,
    templateId: projects.templateId,
    // Raw, qualified SQL: in a select list Drizzle leaves column names bare, and `id` would be the task's own.
    done: sql<number>`(select count(*)::int from tasks t where t.project_id = projects.id and t.status = 'done')`,
    total: sql<number>`(select count(*)::int from tasks t where t.project_id = projects.id and t.status <> 'cancelled')`,
    docsToReview: sql<number>`(select count(*)::int from client_documents d where d.project_id = projects.id and d.review_status = 'pending' and d.archived_at is null
      and (d.ask_answer_id is null or exists (select 1 from client_ask_answers a where a.id = d.ask_answer_id and a.submitted_at is not null)))`,
  }).from(projects).where(and(eq(projects.clientId, clientId), sql`${projects.status} <> 'archived'`, projectVisible(actor)))
    .orderBy(sql`case ${projects.status} when 'active' then 0 when 'draft' then 1 when 'on_hold' then 2 else 3 end`, asc(projects.name))
  const visible = new Map(prows.map(p => [p.id, p]))

  const offers = await db.select().from(plannedProjects).where(and(eq(plannedProjects.clientId, clientId), isNull(plannedProjects.archivedAt)))
    .orderBy(sql`case ${plannedProjects.status} when 'sent' then 0 when 'idea' then 1 else 2 end`, desc(plannedProjects.updatedAt))

  // Services (templates) the actor can see: names for offers and projects, and the payment plan of each offer's service.
  const tplIds = [...new Set([...offers.map(o => o.templateId), ...prows.map(p => p.templateId)].filter((x): x is string => !!x))]
  const [tpls, plans] = tplIds.length
    ? await Promise.all([
        db.select({ id: projectTemplates.id, name: projectTemplates.name }).from(projectTemplates).where(and(inArray(projectTemplates.id, tplIds), canSeeTemplate(actor))),
        db.select({ templateId: projectTemplatePayments.templateId, label: projectTemplatePayments.label, percent: projectTemplatePayments.percent, moment: projectTemplatePayments.moment })
          .from(projectTemplatePayments).where(inArray(projectTemplatePayments.templateId, tplIds)).orderBy(asc(projectTemplatePayments.position)),
      ])
    : [[], []]
  const names = new Map(tpls.map(t => [t.id, t.name]))

  const { projects: seen } = await viewContextFor(db, actor, offers) // an archived project still keeps its id
  const offerOf = new Map(offers.filter(o => o.projectId).map(o => [o.projectId!, o]))
  const shaped = await Promise.all(offers.map(async (o) => {
    const p = o.projectId ? visible.get(o.projectId) : undefined
    const stack = o.status === 'idea' || o.status === 'sent' ? 'open' as const
      : o.status === 'won' && p?.needsPreparation && p.status !== 'completed' ? 'to_prepare' as const : 'closed' as const
    // The plan in percent for everyone; its amounts only with finance and an estimate (unknown ≠ zero).
    const tplPlan = o.templateId && names.has(o.templateId) ? plans.filter(x => x.templateId === o.templateId) : []
    const amounts = actor.canViewFinance && o.estimatedAmount != null && tplPlan.length ? splitByPercent(o.estimatedAmount, tplPlan.map(x => x.percent)) : null
    const pays = p ? await paymentsView(actor, p.id) : []
    return {
      ...plannedView(actor, o, { names, projects: seen }), stack,
      plan: tplPlan.map((x, i) => ({ label: x.label, percent: x.percent, moment: x.moment, ...(amounts ? { amount: amounts[i]! } : {}) })),
      project: p ? { id: p.id, name: p.name, status: p.status, needsPreparation: p.needsPreparation, payments: { received: pays.filter(x => x.received).length, total: pays.length } } : null,
    }
  }))
  const rank = { to_prepare: 0, open: 1, closed: 2 }
  shaped.sort((a, b) => rank[a.stack] - rank[b.stack])

  const billing = actor.canManageAccounting ? await billingOf(clientId, today) : undefined
  const counts = {
    openOffers: shaped.filter(o => o.stack === 'open').length, toPrepare: shaped.filter(o => o.stack === 'to_prepare').length, projects: prows.length,
    ...(billing ? { overdueInvoices: billing.reduce((n, b) => n + b.overdueCount, 0) } : {}),
  }

  return {
    id: client.id, name: client.name, status: client.status, stage: client.stage, stageChangedAt: client.stageChangedAt,
    daysInStage: daysInStage(client.stageChangedAt), lostReason: client.lostReason, lostNote: client.lostNote, version: client.version,
    salesOwner: client.salesOwnerId ? { id: client.salesOwnerId, name: client.salesOwnerName ?? '' } : null,
    contact: contact ?? null,
    path: stagePath(client.stage),
    steps: await listSteps(actor, { clientId }),
    counts,
    offers: shaped,
    projects: prows.map(p => ({
      id: p.id, name: p.name, status: p.status, startDate: p.startDate, dueDate: p.dueDate, needsPreparation: p.needsPreparation,
      tasks: { done: p.done, total: p.total }, docsToReview: p.docsToReview,
      offer: offerOf.has(p.id) ? { id: offerOf.get(p.id)!.id, name: offerOf.get(p.id)!.name } : null,
      service: p.templateId && names.has(p.templateId) ? { id: p.templateId, name: names.get(p.templateId)! } : null,
    })),
    ...(billing ? { billing } : {}),
  }
}

/** What the client's issued invoices still owe, per currency: not due yet and overdue (the invoice list's states). */
async function billingOf(clientId: string, today: string) {
  const s = paymentState(today)
  const rows = await getDb().select({ currency: invoices.currency, pending: s.pendingTotal, overdue: s.overdue, dueDate: invoices.dueDate })
    .from(invoices).where(and(eq(invoices.clientId, clientId), eq(invoices.kind, 'invoice'), eq(invoices.status, 'issued')))
  const by = new Map<string, { currency: string, due: bigint, dueCount: number, nextDueDate: string | null, overdue: bigint, overdueCount: number, oldestOverdueDate: string | null }>()
  for (const r of rows) {
    const cents = toCents(r.pending ?? '0')
    if (cents <= 0n) continue
    const b = by.get(r.currency) ?? { currency: r.currency, due: 0n, dueCount: 0, nextDueDate: null, overdue: 0n, overdueCount: 0, oldestOverdueDate: null }
    if (r.overdue) {
      b.overdue += cents
      b.overdueCount++
      if (r.dueDate && (!b.oldestOverdueDate || r.dueDate < b.oldestOverdueDate)) b.oldestOverdueDate = r.dueDate
    }
    else {
      b.due += cents
      b.dueCount++
      if (r.dueDate && (!b.nextDueDate || r.dueDate < b.nextDueDate)) b.nextDueDate = r.dueDate
    }
    by.set(r.currency, b)
  }
  return [...by.values()].sort((a, b) => a.currency.localeCompare(b.currency)).map(b => ({ ...b, due: fromCents(b.due), overdue: fromCents(b.overdue) }))
}
