// What happens to a quote once it leaves the editor (accounting-invoicing OR-8, accounting 08): its PDF, sending it to
// the client, and the client's answer. All three are outward: agents propose them (`approval: 'accounting'`).
//
// Sending a draft numbers it on the first time (the company's quote series, locked like issuing an invoice: consecutive
// and never lost if anything fails), sets today as its date if it has none, and stores the revision's PDF; a revision
// keeps its number. Sending again a sent quote mails the same stored PDF. Accepting can win the linked planned project in
// the same transaction, with the quote's net as the project's agreed amount: all or nothing.
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import ca from '../../../i18n/locales/ca.json'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { clientAccounts, files, legalEntities, numberSeries, plannedProjects, quotes } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { discard, filePath, storeFile } from '../files'
import { onceByKey } from '../idempotency'
import { enqueueDocumentMail, smtpConfig } from '../mail'
import { id } from '../../utils/schemas'
import { requireAccounting } from './access'
import { discountOf, documentView, storedTotals, today } from './documents'
import { bankFor, buildPdfData, exemptionsOf, logoFor, partyFrom, renderPdf } from './pdf'
import { defaultRecipients, fill, unique, type MailDraft, type SendInput } from './send'
import { upcomingNumber } from './series'
import { loadQuote, quoteTotals, quoteView, writeQuoteLines, type Quote } from './quotes'

export const AcceptInput = z.object({
  version: z.number().int().positive().meta({ description: 'The quote\'s current version (409 stale otherwise)' }),
  winPlanned: z.boolean().optional().meta({ description: 'Also win the linked planned project (it must be open): the real project is created with the quote\'s net (after discount, before tax) as its agreed amount, in the same step. Needs what winning needs, plus the finance permission for the amount' }),
  areaId: id.optional().meta({ description: 'With `winPlanned`: the area of the new project (required then)' }),
  ownerId: z.string().min(1).nullish().meta({ description: 'With `winPlanned`: the project owner; default the client\'s sales owner' }),
}).refine(b => !b.winPlanned || b.areaId, { message: 'required with winPlanned', path: ['areaId'] })
export const RejectInput = z.object({
  version: z.number().int().positive().meta({ description: 'The quote\'s current version (409 stale otherwise)' }),
  reason: z.string().trim().min(1).max(1000).optional().meta({ description: 'What the client said, for the team' }),
})

// ---- PDF

/** `P-2026-0001.pdf`, `P-2026-0001-v2.pdf` for a later revision, `esborrany-<id>.pdf` before the first sending. */
export const quotePdfName = (q: Pick<Quote, 'id' | 'number' | 'revision'>) =>
  (q.number ? `${q.number.replace(/[^\w.-]+/g, '_')}${q.revision > 1 ? `-v${q.revision}` : ''}.pdf` : `esborrany-${q.id.slice(0, 8)}.pdf`)

/** Render the quote as it is now (quotes are never frozen: the company's and client's data are the live ones). */
async function renderQuote(db: DbOrTx, q: Quote) {
  const [entity] = await db.select().from(legalEntities).where(eq(legalEntities.id, q.legalEntityId))
  const [client] = await db.select().from(clientAccounts).where(eq(clientAccounts.id, q.clientId))
  const { lines, totals } = await quoteTotals(db, q)
  const discount = discountOf(q.discountKind, q.discountValue)
  const draft = q.status === 'draft'
  const data = buildPdfData({
    kind: 'quote', draft, number: q.number && (q.revision > 1 ? `${q.number} · v${q.revision}` : q.number), secondLocale: q.secondLocale, currency: q.currency,
    issuer: { ...partyFrom(entity!), registryText: entity!.registryText },
    customer: { ...partyFrom(client!), legalName: client!.legalName ?? (client!.isBusiness ? null : client!.name) },
    entity: { accentColor: entity!.accentColor, footerText: entity!.footerText },
    dates: { issueDate: q.issueDate, operationDate: null, dueDate: null, validUntil: q.validUntil },
    rectifies: null, discount, view: await documentView(db, lines, totals),
    exemptions: await exemptionsOf(db, lines), bank: await bankFor(db, q.bankAccountId), notes: q.notes,
  })
  const createdAt = !draft && q.issueDate ? new Date(`${q.issueDate}T00:00:00Z`) : new Date()
  return renderPdf(data, await logoFor(db, entity!), createdAt)
}

/** Render and store the current revision's PDF (`files.owner_type = 'quote_pdf'`); returns the storage key. */
async function storeQuotePdf(tx: DbOrTx, actor: Actor, quoteId: string): Promise<string> {
  const q = await loadQuote(tx, quoteId)
  const bytes = await renderQuote(tx, q)
  const stored = await storeFile(bytes, quotePdfName(q), { scan: false })
  try {
    const [f] = await tx.insert(files).values({ ...stored, ownerType: 'quote_pdf', ownerId: q.id, createdBy: actor.userId }).returning({ id: files.id })
    await tx.update(quotes).set({ pdfFileId: f!.id }).where(eq(quotes.id, q.id))
  }
  catch (err) {
    await discard(stored.storageKey)
    throw err
  }
  return stored.storageKey
}

export type QuotePdf = { stored: true, path: string, name: string, type: string, size: number } | { stored: false, bytes: Buffer, name: string }

/** GET /quotes/{id}/pdf. Draft: generated now with the watermark, not stored. Sent once: the revision's stored copy. */
export async function quotePdf(actor: Actor, quoteId: string): Promise<QuotePdf> {
  requireAccounting(actor)
  const db = getDb()
  let q = await loadQuote(db, quoteId)
  if (q.status === 'draft') return { stored: false, bytes: await renderQuote(db, q), name: quotePdfName(q) }
  if (!q.pdfFileId) {
    const created: string[] = []
    try {
      await db.transaction(async (tx) => {
        const cur = await loadQuote(tx, quoteId, true)
        if (!cur.pdfFileId) created.push(await storeQuotePdf(tx, actor, quoteId))
      })
    }
    catch (err) {
      await Promise.all(created.map(discard))
      throw err
    }
    q = await loadQuote(db, quoteId)
  }
  const [f] = await db.select().from(files).where(and(eq(files.id, q.pdfFileId!), eq(files.ownerType, 'quote_pdf')))
  if (!f) notFound()
  return { stored: true, path: filePath(f!.storageKey), name: quotePdfName(q), type: f!.mimeType, size: f!.sizeBytes }
}

/** The stored PDF a signed link opens (sent, accepted or rejected); null for a draft. */
export async function quoteSharedFile(db: DbOrTx, quoteId: string) {
  const [r] = await db.select({ q: quotes, storageKey: files.storageKey }).from(quotes)
    .innerJoin(files, and(eq(files.id, quotes.pdfFileId), eq(files.ownerType, 'quote_pdf'))).where(eq(quotes.id, quoteId))
  return r && r.q.status !== 'draft' ? { path: filePath(r.storageKey), name: quotePdfName(r.q) } : null
}

// ---- sending

const requireOpenQuote = (q: Quote) => {
  if (q.status === 'accepted' || q.status === 'rejected') fail(409, 'quote_locked')
}

/** The number the quote has, or the one its first sending would take now (it can still be taken by someone else first). */
async function numberFor(db: DbOrTx, q: Quote) {
  if (q.number) return q.number
  const [series] = await db.select().from(numberSeries).where(and(eq(numberSeries.legalEntityId, q.legalEntityId), eq(numberSeries.kind, 'quote')))
  if (!series) fail(409, 'series_missing')
  return upcomingNumber(series!, Number((q.issueDate ?? await today(db)).slice(0, 4))).number
}

async function quoteMailDraft(db: DbOrTx, q: Quote): Promise<MailDraft> {
  const m = ca.mail as Record<string, string>
  const [entity] = await db.select({ name: legalEntities.name }).from(legalEntities).where(eq(legalEntities.id, q.legalEntityId))
  const number = await numberFor(db, q)
  const vars = { number, company: entity?.name ?? '' }
  return {
    to: await defaultRecipients(db, q.clientId), cc: [], subject: fill(m.quoteSubject!, vars), message: fill(m.quoteText!, vars),
    attachmentName: quotePdfName({ ...q, number }), mailAvailable: smtpConfig() !== null,
  }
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
  let number = q.number
  if (!number) {
    const [series] = await tx.select().from(numberSeries).where(and(eq(numberSeries.legalEntityId, q.legalEntityId), eq(numberSeries.kind, 'quote'))).for('update')
    if (!series) fail(409, 'series_missing')
    const year = Number(issueDate.slice(0, 4))
    const next = upcomingNumber(series!, year)
    number = next.number
    await tx.update(numberSeries).set({ nextNumber: next.n + 1, issuedCount: series!.issuedCount + 1, lastYear: year, updatedAt: new Date() }).where(eq(numberSeries.id, series!.id))
  }
  await writeQuoteLines(tx, q.id, lines, totals)
  // Sent from this instant (a sent quote always has `sent_*`); the mail step below records how and to whom.
  await tx.update(quotes).set({ status: 'sent', number, issueDate, ...storedTotals(totals), sentAt: new Date(), sentTo: [], sentVia: 'manual', version: q.version + 1, updatedAt: new Date() })
    .where(eq(quotes.id, q.id))
    .catch((err: unknown) => (isUniqueViolation(err) ? fail(409, 'number_taken', { number }) : Promise.reject(err)))
  written.push(await storeQuotePdf(tx, actor, q.id))
  return loadQuote(tx, q.id)
}

/**
 * POST /quotes/{id}/send. A draft is frozen as the sent revision first (number on the first time, PDF stored); a sent one
 * is sent again with the same PDF. By email: queued with the PDF attached (no SMTP: 409 mail_unavailable and nothing
 * changes). `sentManually`: only recorded. Audited with how many addresses, never the addresses.
 */
export async function sendQuote(actor: Actor, quoteId: string, input: z.output<typeof SendInput>, key?: string) {
  requireAccounting(actor)
  const manual = !!input.sentManually
  if (!manual && !smtpConfig()) fail(409, 'mail_unavailable')
  const written: string[] = []
  try {
    return await onceByKey(actor.userId, key, 'quotes.send', async (tx) => {
      let q = await loadQuote(tx, quoteId, true)
      requireOpenQuote(q)
      const first = q.status === 'draft'
      if (first) q = await freezeDraft(tx, actor, q, written)
      else if (!q.pdfFileId) {
        written.push(await storeQuotePdf(tx, actor, q.id))
        q = await loadQuote(tx, q.id)
      }
      const draft = await quoteMailDraft(tx, q)
      const to = unique(input.to ?? (manual ? [] : draft.to))
      const cc = unique(input.cc ?? []).filter(a => !to.some(t => t.toLowerCase() === a.toLowerCase()))
      if (!manual) {
        if (!to.length) fail(400, 'recipients_required')
        const queued = await enqueueDocumentMail(tx, {
          kind: 'quote', to, cc, subject: input.subject ?? draft.subject, text: input.message ?? draft.message, fileId: q.pdfFileId!, fileName: draft.attachmentName,
        })
        if (!queued) fail(409, 'mail_unavailable')
      }
      const sentAt = new Date()
      const [row] = await tx.update(quotes).set({ sentAt, sentTo: [...to, ...cc], sentVia: manual ? 'manual' : 'email', updatedAt: sentAt }).where(eq(quotes.id, q.id)).returning()
      await audit(tx, actor, 'quote.send', 'quote', q.id, { number: q.number, revision: q.revision, first, via: manual ? 'manual' : 'email', recipients: to.length, cc: cc.length })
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
      projectId = await winPlannedIn(tx, actor, planned!.id, { version: planned!.version, areaId: input.areaId!, ownerId: input.ownerId }, { agreedAmount: q.netTotal })
      wonPlannedProjectId = planned!.id
    }
    const now = new Date()
    const [row] = await tx.update(quotes).set({ status: 'accepted', decidedAt: now, projectId, version: q.version + 1, updatedAt: now }).where(eq(quotes.id, q.id)).returning()
    await audit(tx, actor, 'quote.accept', 'quote', q.id, { number: q.number, revision: q.revision, ...(wonPlannedProjectId ? { wonPlannedProjectId, projectId } : {}) })
    return quoteView(tx, row!)
  })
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

const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === '23505' || (err as { cause?: { code?: string } })?.cause?.code === '23505'
