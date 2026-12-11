// What happens to a quote once it leaves the editor (accounting-invoicing OR-8, accounting 08): its PDF, sending it to
// the client, and the client's answer. All three are outward: agents propose them (`approval: 'accounting'`).
//
// Sending a draft numbers it on the first time (the company's quote series, locked like issuing an invoice: consecutive
// and never lost if anything fails), sets today as its date if it has none, and stores the revision's PDF; a revision
// keeps its number. Sending again a sent quote mails the same stored PDF. Accepting can win the linked planned project in
// the same transaction, with the quote's net as the project's agreed amount: all or nothing.
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { legalEntities, plannedProjects, quotes } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'
import { discard } from '../files'
import { onceByKey } from '../idempotency'
import { id } from '../../utils/schemas'
import { requireAccounting } from './access'
import { storedTotals, today } from './documents'
import { documentPdfs, renderDocument } from './pdf'
import { deliver, mailDraft, requireMailer, SendInput } from './send'
import { numberOn, numberTaken, seriesOf, takeNumber } from './series'
import { findQuote, loadQuote, quoteTotals, quoteView, writeQuoteLines, type Quote } from './quotes'

/** Sending a quote freezes what goes to the client: it carries the version that was reviewed (409 stale if it changed since). */
export const QuoteSendInput = SendInput.extend({
  version: z.number().int().positive().meta({ description: 'The quote version you reviewed (GET /quotes/{id}); if it changed since, 409 stale and nothing is sent' }),
})

export const AcceptInput = z.object({
  version: z.number().int().positive().meta({ description: 'The quote\'s current version (409 stale otherwise)' }),
  winPlanned: z.boolean().optional().meta({ description: 'Also win the linked planned project (it must be open): the real project is created with the quote\'s net (after discount, before tax) as its agreed amount, in the same step. Needs what winning needs, plus the finance permission for the amount' }),
  areaId: id.optional().meta({ description: 'With `winPlanned`: the area of the new project (required then)' }),
  ownerId: z.string().min(1).nullish().meta({ description: 'With `winPlanned`: the project owner; default the client\'s sales owner' }),
  startDate: z.iso.date().nullish().meta({ description: 'With `winPlanned`: the start date, required when the offer has a service (the project is born as a draft with its phases and payments, «Prepara el projecte» pending)' }),
}).refine(b => !b.winPlanned || b.areaId, { message: 'required with winPlanned', path: ['areaId'] })
export const RejectInput = z.object({
  version: z.number().int().positive().meta({ description: 'The quote\'s current version (409 stale otherwise)' }),
  reason: z.string().trim().min(1).max(1000).optional().meta({ description: 'What the client said, for the team' }),
})

// ---- PDF

/** `P-2026-0001.pdf`, `P-2026-0001-v2.pdf` for a later revision, `esborrany-<id>.pdf` before the first sending. */
export const quotePdfName = (q: Pick<Quote, 'id' | 'number' | 'revision'>) =>
  (q.number ? `${q.number.replace(/[^\w.-]+/g, '_')}${q.revision > 1 ? `-v${q.revision}` : ''}.pdf` : `esborrany-${q.id.slice(0, 8)}.pdf`)

/** The quote as it is now (quotes are never frozen: the company's and client's data are the live ones). */
export const quotePdfs = documentPdfs<Quote>({
  ownerType: 'quote_pdf',
  find: findQuote,
  render: async (db, q) => renderDocument(db, q, (await quoteTotals(db, q)).lines, {
    kind: 'quote', number: q.number && (q.revision > 1 ? `${q.number} · v${q.revision}` : q.number), rectifies: null,
    dates: { issueDate: q.issueDate, operationDate: null, dueDate: null, validUntil: q.validUntil },
  }),
  fileName: quotePdfName,
  attach: (tx, id, fileId) => tx.update(quotes).set({ pdfFileId: fileId }).where(eq(quotes.id, id)),
})

/** GET /quotes/{id}/pdf. Draft: generated now with the watermark, not stored. Sent once: the revision's stored copy. */
export const quotePdf = quotePdfs.get

// ---- sending

const requireOpenQuote = (q: Quote) => {
  if (q.status === 'accepted' || q.status === 'rejected') fail(409, 'quote_locked')
}

/** The number the quote has, or the one its first sending would take now (it can still be taken by someone else first). */
async function numberFor(db: DbOrTx, q: Quote) {
  return q.number ?? numberOn(await seriesOf(db, q.legalEntityId, 'quote'), q.issueDate ?? await today(db))
}

async function quoteMailDraft(db: DbOrTx, q: Quote) {
  const [entity] = await db.select({ name: legalEntities.name }).from(legalEntities).where(eq(legalEntities.id, q.legalEntityId))
  const number = await numberFor(db, q)
  return mailDraft(db, q.clientId, 'quote', { number, company: entity?.name ?? '' }, quotePdfName({ ...q, number }))
}

/** GET /quotes/{id}/mail-draft: the mail «Envia» would send by default (for a draft, with the number it would take). */
export async function getQuoteMailDraft(actor: Actor, quoteId: string) {
  requireAccounting(actor)
  const db = getDb()
  const q = await loadQuote(db, quoteId)
  requireOpenQuote(q)
  return quoteMailDraft(db, q)
}

/**
 * A draft becomes the sent revision: lines, taxes and totals checked and written again, the number taken from the
 * quote series on the first sending (the series row held `FOR UPDATE` until the transaction ends), today as its date if
 * it has none, and its PDF stored. `written` collects the PDF's bytes on disk, removed by the caller on rollback.
 */
async function freezeDraft(tx: Tx, actor: Actor, q: Quote, written: string[]) {
  const { lines, totals } = await quoteTotals(tx, q)
  if (!lines.length) fail(409, 'no_lines')
  if (!totals.complete) fail(409, 'tax_required', { positions: lines.flatMap((l, i) => (l.taxRateId || l.taxExemptionId ? [] : [i])) })
  const issueDate = q.issueDate ?? await today(tx)
  if (q.validUntil && q.validUntil < issueDate) fail(400, 'invalid_interval')
  const number = q.number ?? await takeNumber(tx, await seriesOf(tx, q.legalEntityId, 'quote', true), issueDate)
  await writeQuoteLines(tx, q.id, lines, totals)
  // Sent from this instant (a sent quote always has `sent_*`); the mail step below records how and to whom.
  await tx.update(quotes).set({ status: 'sent', number, issueDate, ...storedTotals(totals), sentAt: new Date(), sentTo: [], sentVia: 'manual', version: q.version + 1, updatedAt: new Date() })
    .where(eq(quotes.id, q.id))
    .catch(numberTaken(number))
  written.push(await quotePdfs.store(tx, actor, q.id))
  return loadQuote(tx, q.id)
}

/**
 * POST /quotes/{id}/send. A draft is frozen as the sent revision first (number on the first time, PDF stored); a sent one
 * is sent again with the same PDF. By email: queued with the PDF attached (no SMTP: 409 mail_unavailable and nothing
 * changes). `sentManually`: only recorded. Audited with how many addresses, never the addresses.
 */
export async function sendQuote(actor: Actor, quoteId: string, input: z.output<typeof QuoteSendInput>, key?: string) {
  requireAccounting(actor)
  requireMailer(input)
  const written: string[] = []
  try {
    return await onceByKey(actor.userId, key, 'quotes.send', async (tx) => {
      let q = await loadQuote(tx, quoteId, true)
      requireOpenQuote(q)
      if (q.version !== input.version) fail(409, 'stale')
      const first = q.status === 'draft'
      if (first) q = await freezeDraft(tx, actor, q, written)
      else if (!q.pdfFileId) {
        written.push(await quotePdfs.store(tx, actor, q.id))
        q = await loadQuote(tx, q.id)
      }
      const { sent, audit: how } = await deliver(tx, 'quote', q.pdfFileId, await quoteMailDraft(tx, q), input)
      const [row] = await tx.update(quotes).set(sent).where(eq(quotes.id, q.id)).returning()
      await audit(tx, actor, 'quote.send', 'quote', q.id, { number: q.number, revision: q.revision, first, ...how })
      return quoteView(tx, row!)
    })
  }
  catch (err) {
    await Promise.all(written.map(discard))
    throw err
  }
}

// ---- the client's answer

/**
 * POST /quotes/{id}/accept (only a sent quote; an expired one too: the client may still say yes). With `winPlanned`, the
 * linked planned project is won in the same transaction (`winPlannedIn`) with the quote's net as the agreed amount and
 * the new project is linked to the quote; if winning fails, the quote is not accepted either.
 */
export async function acceptQuote(actor: Actor, quoteId: string, input: z.output<typeof AcceptInput>, key?: string) {
  requireAccounting(actor)
  // The agreed amount is an amount on a project: the finance permission, as when setting it anywhere else.
  if (input.winPlanned && !actor.canViewFinance) fail(403, 'finance_forbidden')
  return onceByKey(actor.userId, key, 'quotes.accept', async (tx) => {
    const q = await loadQuote(tx, quoteId, true)
    if (q.status !== 'sent') fail(409, 'not_sent')
    if (q.version !== input.version) fail(409, 'stale')
    let projectId = q.projectId
    let wonPlannedProjectId: string | null = null
    if (input.winPlanned) {
      if (!q.plannedProjectId) fail(409, 'no_planned_project')
      const [planned] = await tx.select().from(plannedProjects).where(eq(plannedProjects.id, q.plannedProjectId!)).for('update')
      if (planned!.currency !== q.currency) fail(409, 'currency_mismatch', { plannedCurrency: planned!.currency })
      // Loaded here: the pipeline module reaches the route contracts, which reach this module (an import cycle).
      const { winPlannedIn } = await import('../pipeline/planned-projects')
      projectId = await winPlannedIn(tx, actor, planned!.id, { version: planned!.version, areaId: input.areaId!, ownerId: input.ownerId, startDate: input.startDate }, { agreedAmount: q.netTotal })
      wonPlannedProjectId = planned!.id
    }
    const now = new Date()
    const [row] = await tx.update(quotes).set({ status: 'accepted', decidedAt: now, projectId, version: q.version + 1, updatedAt: now }).where(eq(quotes.id, q.id)).returning()
    await audit(tx, actor, 'quote.accept', 'quote', q.id, { number: q.number, revision: q.revision, ...(wonPlannedProjectId ? { wonPlannedProjectId, projectId } : {}) })
    // v0.37.0: the project's payments are invoiced through this quote's billing plan (same count, by position).
    if (wonPlannedProjectId && projectId) await (await import('../project-payments')).linkQuotePlan(tx, projectId, q.id)
    return quoteView(tx, row!)
  })
}

/**
 * Winning an offer can also mark one of its sent quotes accepted (v0.37.0, offer-to-project 05: offered, never by
 * itself), in the winning transaction: the accounting flag, a sent quote of that offer at the version seen (409
 * quote_not_sendable / stale otherwise). The quote is linked to the new project.
 */
export async function acceptQuoteOfWin(tx: DbOrTx, actor: Actor, ref: { id: string, version: number }, plannedProjectId: string, projectId: string) {
  requireAccounting(actor)
  const q = await loadQuote(tx, ref.id, true)
  if (q.plannedProjectId !== plannedProjectId || q.status !== 'sent') fail(409, 'quote_not_sendable')
  if (q.version !== ref.version) fail(409, 'stale')
  const now = new Date()
  await tx.update(quotes).set({ status: 'accepted', decidedAt: now, projectId, version: q.version + 1, updatedAt: now }).where(eq(quotes.id, q.id))
  await audit(tx, actor, 'quote.accept', 'quote', q.id, { number: q.number, revision: q.revision, wonPlannedProjectId: plannedProjectId, projectId })
}

/** POST /quotes/{id}/reject: only a sent quote; the reason is for the team. */
export async function rejectQuote(actor: Actor, quoteId: string, input: z.output<typeof RejectInput>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const q = await loadQuote(tx, quoteId, true)
    if (q.status !== 'sent') fail(409, 'not_sent')
    if (q.version !== input.version) fail(409, 'stale')
    const now = new Date()
    const [row] = await tx.update(quotes).set({ status: 'rejected', decidedAt: now, rejectReason: input.reason ?? null, version: q.version + 1, updatedAt: now }).where(eq(quotes.id, q.id)).returning()
    await audit(tx, actor, 'quote.reject', 'quote', q.id, { number: q.number, revision: q.revision })
    return quoteView(tx, row!)
  })
}
