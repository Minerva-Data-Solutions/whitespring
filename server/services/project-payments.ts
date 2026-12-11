// The payment plan of a project (v0.37.0, offer-to-project 06): what the team sees of it, when a share becomes «a punt
// per facturar», and its link to the quote's billing plan. Nothing here ever invoices: issuing stays an accounting
// action (`approval: 'accounting'`). Amounts and invoices only reach people with the accounting flag.
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { invoicePayments, invoices, projectPayments, projects, quoteMilestones, quotes, tasks } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { notifyPaymentReady } from './templates/instantiate'
import { lockProjectChain } from './project-lock'
import { fromCents, toCents } from '../../shared/utils/money'
import { milestoneNets } from './accounting/quotes'

/**
 * Link the project's payments to a quote's billing milestones, by position, when both have the same number of shares
 * and the payments are not linked yet. Returns how many were linked.
 */
export async function linkQuotePlan(tx: DbOrTx, projectId: string, quoteId: string) {
  const [pays, qms] = await Promise.all([
    tx.select().from(projectPayments).where(eq(projectPayments.projectId, projectId)).orderBy(asc(projectPayments.position)),
    tx.select().from(quoteMilestones).where(eq(quoteMilestones.quoteId, quoteId)).orderBy(asc(quoteMilestones.position)),
  ])
  if (!pays.length || pays.length !== qms.length || pays.some(p => p.quoteMilestoneId)) return 0
  for (const [i, p] of pays.entries()) await tx.update(projectPayments).set({ quoteMilestoneId: qms[i]!.id, updatedAt: new Date() }).where(eq(projectPayments.id, p.id))
  return pays.length
}

/** After winning: the offer's accepted quote (the newest), if any, carries the billing plan. */
export async function linkAcceptedQuote(tx: DbOrTx, projectId: string, plannedProjectId: string) {
  const [q] = await tx.select({ id: quotes.id }).from(quotes).where(and(eq(quotes.plannedProjectId, plannedProjectId), eq(quotes.status, 'accepted'))).orderBy(sql`${quotes.decidedAt} desc nulls last`).limit(1)
  if (q) await linkQuotePlan(tx, projectId, q.id)
}

/**
 * A task was closed: if it left its phase without open tasks (and at least one done), the phase's «at the end of the
 * phase» payments become ready; if it left the project without open tasks, the «at the end of the project» ones. Each
 * becomes ready once (never back by itself) and tells accounting.
 */
export async function readyAfterTaskClosed(tx: DbOrTx, actor: Actor, task: { projectId: string, milestoneId: string | null }) {
  // Two tasks closed at once must not each count the other as open (callers lock before writing the task; re-entrant).
  await lockProjectChain(tx, task.projectId)
  const pending = await tx.select().from(projectPayments).where(and(eq(projectPayments.projectId, task.projectId), eq(projectPayments.status, 'pending'), inArray(projectPayments.moment, ['phase_end', 'project_end'])))
  if (!pending.length) return
  const open = async (milestoneId: string | null) => {
    const [r] = await tx.select({ open: sql<number>`count(*) filter (where ${tasks.status} not in ('done', 'cancelled'))::int`, done: sql<number>`count(*) filter (where ${tasks.status} = 'done')::int` })
      .from(tasks).where(and(eq(tasks.projectId, task.projectId), milestoneId ? eq(tasks.milestoneId, milestoneId) : undefined))
    return r!
  }
  const ready: typeof pending = []
  if (task.milestoneId && pending.some(p => p.moment === 'phase_end' && p.milestoneId === task.milestoneId)) {
    const c = await open(task.milestoneId)
    if (!c.open && c.done) ready.push(...pending.filter(p => p.moment === 'phase_end' && p.milestoneId === task.milestoneId))
  }
  if (pending.some(p => p.moment === 'project_end')) {
    const c = await open(null)
    if (!c.open && c.done) ready.push(...pending.filter(p => p.moment === 'project_end'))
  }
  if (!ready.length) return
  const [p] = await tx.select({ name: projects.name }).from(projects).where(eq(projects.id, task.projectId))
  for (const x of ready) {
    const done = await tx.update(projectPayments).set({ status: 'ready', readyAt: new Date(), updatedAt: new Date() }).where(and(eq(projectPayments.id, x.id), eq(projectPayments.status, 'pending'))).returning({ id: projectPayments.id })
    if (!done.length) continue
    await audit(tx, actor, 'project.payment_ready', 'project', task.projectId, { paymentId: x.id, moment: x.moment })
    await notifyPaymentReady(tx, task.projectId, p!.name, x.id, x.label)
  }
}

/**
 * The plan as the actor may see it: label, share, moment, phase, expected date and whether it was received (paid in
 * full) for everyone internal; with the accounting flag also its state, the invoice and the quote milestone's amount.
 */
export async function paymentsView(actor: Actor, projectId: string, db: DbOrTx = getDb()) {
  const rows = await db.select().from(projectPayments).where(eq(projectPayments.projectId, projectId)).orderBy(asc(projectPayments.position))
  const qmIds = rows.map(r => r.quoteMilestoneId).filter((x): x is string => !!x)
  const invs = qmIds.length
    ? await db.select({ id: invoices.id, number: invoices.number, status: invoices.status, total: invoices.total, quoteMilestoneId: invoices.quoteMilestoneId,
        paid: sql<string>`coalesce((select sum(${invoicePayments.amount}) from ${invoicePayments} where ${invoicePayments.invoiceId} = ${invoices.id}), 0)` })
      .from(invoices).where(and(inArray(invoices.quoteMilestoneId, qmIds), ne(invoices.status, 'cancelled'), eq(invoices.kind, 'invoice')))
    : []
  // The net each linked milestone invoices, exactly as invoicing it would (the last one takes the rounding).
  const amounts = new Map<string, { quoteId: string, amount: string, currency: string }>()
  if (qmIds.length && actor.canManageAccounting) {
    const qs = await db.selectDistinct({ id: quotes.id, net: quotes.netTotal, currency: quotes.currency }).from(quotes).innerJoin(quoteMilestones, eq(quoteMilestones.quoteId, quotes.id)).where(inArray(quoteMilestones.id, qmIds))
    for (const q of qs) {
      const ms = await db.select().from(quoteMilestones).where(eq(quoteMilestones.quoteId, q.id)).orderBy(asc(quoteMilestones.position))
      milestoneNets(ms, toCents(q.net)).forEach((n, i) => amounts.set(ms[i]!.id, { quoteId: q.id, amount: fromCents(n), currency: q.currency }))
    }
  }
  return rows.map((r) => {
    const inv = invs.find(i => i.quoteMilestoneId === r.quoteMilestoneId)
    const received = !!inv && inv.status === 'issued' && inv.total != null && toCents(inv.paid) >= toCents(inv.total)
    const qm = r.quoteMilestoneId ? amounts.get(r.quoteMilestoneId) : undefined
    return {
      id: r.id, label: r.label, percent: r.percent, moment: r.moment, milestoneId: r.milestoneId, dueDate: r.dueDate, received,
      ...(actor.canManageAccounting
        ? {
            status: r.status, readyAt: r.readyAt, quoteMilestoneId: r.quoteMilestoneId, quoteId: qm?.quoteId ?? null,
            amount: qm?.amount ?? null, currency: qm?.currency ?? null,
            invoice: inv ? { id: inv.id, number: inv.number, status: inv.status, paid: received } : null,
          }
        : {}),
    }
  })
}

