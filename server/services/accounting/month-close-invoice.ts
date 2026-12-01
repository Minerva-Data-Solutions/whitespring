// Invoicing a closed month (accounting-invoicing OR-9, accounting 08). A closed month-close group becomes an invoice
// draft with one line per frozen line, so the draft's net is exactly the close's total; issuing it marks the close
// «sent» with the number (`issue.ts` → `markSentByInvoice`). The accounting flag is enough: the amounts were frozen by
// whoever closed the month with the finance permission, and the draft only copies them. Agents propose it
// (`approval: 'accounting'`).
import { asc, eq } from 'drizzle-orm'
import ca from '../../../i18n/locales/ca.json'
import type { DbOrTx } from '../../database'
import { monthCloseLines, monthCloses, projects } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { fill } from '../mail'
import { liveCloseInvoices } from '../month-close'
import { fromCents, toCents } from '../../../shared/utils/money'
import { addDays, addMonths } from '../../../shared/utils/tz'
import { requireAccounting } from './access'
import type { LineInput } from './documents'
import { insertInvoice } from './invoices'
import { divRound, unscaled } from './totals'

type Line = typeof monthCloseLines.$inferSelect & { projectName: string }

/** «octubre del 2026»: the month as printed on the lines (the installation's language is Catalan). */
const monthLabel = (month: string) => new Intl.DateTimeFormat('ca', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
const comma = (v: string) => v.replace('.', ',')
const clip = (s: string) => (s.length > 2000 ? `${s.slice(0, 1999)}…` : s)

/** An amount as one unit (−1 when negative: prices are never negative). */
const flat = (description: string, amount: string): LineInput => {
  const cents = toCents(amount)
  return { description: clip(description), quantity: cents < 0n ? '-1' : '1', unit: 'unit', unitPrice: fromCents(cents < 0n ? -cents : cents) }
}

/**
 * One draft line per frozen line. Hours: billed hours (3 decimals) × the hourly price when that gives exactly the
 * line's amount; the close sums each session's rounded amount, so when it does not (e.g. 20 min at 50 €/h = 16.67 €,
 * 0.333 h × 50 = 16.65 €), one unit at the line's amount with the hours and price in the text. The rest: one unit.
 */
function lineFor(l: Line, month: string, currency: string): LineInput {
  const w = ca.monthCloseInvoice
  const vars = { project: l.projectName, month: monthLabel(month) }
  switch (l.kind) {
    case 'hours': {
      const seconds = l.billedSeconds ?? 0
      const quantity = divRound(BigInt(seconds) * 1000n, 3600n)
      if (l.unitAmount != null && divRound(quantity * toCents(l.unitAmount), 1000n) === toCents(l.amount)) {
        return { description: clip(fill(w.hours, vars)), quantity: unscaled(quantity, 3), unit: 'hour', unitPrice: l.unitAmount }
      }
      const hours = comma(fromCents(divRound(BigInt(seconds) * 100n, 3600n)))
      const price = l.unitAmount != null ? `${comma(fromCents(toCents(l.unitAmount)))} ${currency}` : ''
      return flat(fill(price ? w.hoursFlat : w.hoursFlatNoPrice, { ...vars, hours, price }), l.amount)
    }
    case 'fixed': return flat(l.description ? fill(w.fixed, { ...vars, reason: l.description }) : fill(w.fixedNoReason, vars), l.amount)
    case 'cost': return flat(fill(w.cost, { ...vars, description: l.description }), l.amount)
    case 'hour_bank': return flat(fill(w.bank, vars), l.amount)
  }
}

/**
 * POST /month-closes/{id}/invoice: an invoice draft for the close's client, issuing company and currency, linked both
 * ways. Only a `closed` close (a `sent` one was invoiced already: 409 close_sent), without an invoice that is not
 * cancelled (409 already_invoiced), and with an issuing company (409 close_without_legal_entity). The operation date is
 * the month's last day; taxes are proposed by the usual rule; the issue date stays empty until issuing.
 */
export async function invoiceMonthClose(actor: Actor, closeId: string, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, `month_close.invoice:${closeId}`, async (tx) => {
    const [c] = await tx.select().from(monthCloses).where(eq(monthCloses.id, closeId)).for('update')
    if (!c) notFound()
    const close = c!
    if (close.status !== 'closed') fail(409, 'close_sent')
    const live = await liveCloseInvoices(tx, close.id)
    if (live.length) fail(409, 'already_invoiced', { invoiceId: live[0]!.id })
    if (!close.legalEntityId) fail(409, 'close_without_legal_entity')
    const lines = await frozenLines(tx, close.id)
    const operationDate = addDays(`${addMonths(close.month, 1)}-01`, -1)
    const invoice = await insertInvoice(tx, actor, {
      legalEntityId: close.legalEntityId!, clientId: close.clientId, currency: close.currency, operationDate,
      lines: lines.map(l => lineFor(l, close.month, close.currency)),
    }, { monthCloseId: close.id })
    await tx.update(monthCloses).set({ invoiceId: invoice.id, version: close.version + 1, updatedAt: new Date() }).where(eq(monthCloses.id, close.id))
    return invoice
  })
}

async function frozenLines(tx: DbOrTx, closeId: string): Promise<Line[]> {
  const rows = await tx.select({ line: monthCloseLines, projectName: projects.name }).from(monthCloseLines)
    .innerJoin(projects, eq(projects.id, monthCloseLines.projectId)).where(eq(monthCloseLines.closeId, closeId)).orderBy(asc(monthCloseLines.position))
  return rows.map(r => ({ ...r.line, projectName: r.projectName }))
}
