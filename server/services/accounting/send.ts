// Sending a document to the client (accounting-invoicing OR-7, accounting 09): an email through the outbox with the
// stored PDF attached, or «marked as sent» by hand. Sending is outward: agents propose it (`approval: 'accounting'`).
// Without SMTP nothing is queued and nothing changes (409 mail_unavailable); a mail is never simulated. Addresses go to
// the document (`sent_to`) and the outbox, never to the audit trail or the logs (only how many).
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import ca from '../../../i18n/locales/ca.json'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, files, invoices } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { enqueueDocumentMail, smtpConfig } from '../mail'
import { requireAccounting } from './access'
import { load, view } from './invoices'
import { invoicePdf, pdfFileName } from './pdf'

type Invoice = typeof invoices.$inferSelect
const Email = z.email().max(254)
export const SendInput = z.object({
  to: z.array(Email).max(10).optional().meta({ description: 'Recipients; default the client\'s billing email, else its email (GET …/mail-draft shows them)' }),
  cc: z.array(Email).max(10).optional().meta({ description: 'Copies (no default)' }),
  subject: z.string().trim().min(1).max(200).regex(/^[^\r\n]*$/, { message: 'one line' }).optional().meta({ description: 'Default from the template, with the number and the company' }),
  message: z.string().trim().min(1).max(5000).optional().meta({ description: 'Mail text; default from the template. The installation\'s brand line is added at the end' }),
  sentManually: z.boolean().optional().meta({ description: 'true: record that it was sent outside Whitespring (no mail, no SMTP needed); `to` is optional then' }),
})

/** What a document mail says by default, from the Catalan templates (`mail.*` in ca.json). */
export interface MailDraft { to: string[], cc: string[], subject: string, message: string, attachmentName: string, mailAvailable: boolean }

export const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
/** Without repeated addresses (case-insensitive), keeping the first spelling. */
export const unique = (xs: string[]) => xs.filter((x, i) => xs.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i)

/** The client's address for documents: its billing email, else its general one; none → empty. */
export async function defaultRecipients(db: DbOrTx, clientId: string) {
  const [c] = await db.select({ billingEmail: clientAccounts.billingEmail, email: clientAccounts.email }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
  const to = c?.billingEmail?.trim() || c?.email?.trim()
  return to ? [to] : []
}

/** Only an issued document goes out: a draft has no number yet, a cancelled invoice is settled by its credit notes. */
function requireIssued(inv: Invoice) {
  if (inv.status !== 'issued') fail(409, 'not_issued')
}

async function invoiceMailDraft(db: DbOrTx, inv: Invoice): Promise<MailDraft> {
  const m = ca.mail as Record<string, string>
  const key = inv.kind === 'credit_note' ? 'creditNote' : 'invoice'
  const [orig] = inv.rectifiesInvoiceId ? await db.select({ number: invoices.number }).from(invoices).where(eq(invoices.id, inv.rectifiesInvoiceId)) : []
  const vars = { number: inv.number ?? '', company: inv.issuerSnapshot?.name ?? '', rectifies: orig?.number ?? '' }
  return {
    to: await defaultRecipients(db, inv.clientId), cc: [],
    subject: fill(m[`${key}Subject`]!, vars), message: fill(m[`${key}Text`]!, vars),
    attachmentName: pdfFileName(inv), mailAvailable: smtpConfig() !== null,
  }
}

/** GET /invoices/{id}/mail-draft: the mail «Envia» would send by default, so the UI and agents start from the same text. */
export async function getInvoiceMailDraft(actor: Actor, invoiceId: string) {
  requireAccounting(actor)
  const db = getDb()
  const inv = await load(db, invoiceId)
  requireIssued(inv)
  return invoiceMailDraft(db, inv)
}

/**
 * POST /invoices/{id}/send. By email: the stored PDF (generated now if the invoice predates OR-5) is queued as an
 * attachment with the given or default recipients, subject and text. `sentManually`: only records it. Either way the
 * invoice keeps when and to whom it was last sent (`sent_at`, `sent_to`, `sent_via`) and the sending is audited.
 */
export async function sendInvoice(actor: Actor, invoiceId: string, input: z.output<typeof SendInput>, key?: string) {
  requireAccounting(actor)
  const manual = !!input.sentManually
  // Before anything else: without SMTP nothing is queued and nothing changes (the UI offers «mark as sent» instead).
  if (!manual && !smtpConfig()) fail(409, 'mail_unavailable')
  const db = getDb()
  const before = await load(db, invoiceId)
  requireIssued(before)
  // The legal copy must exist before it is attached (an invoice issued before PDFs existed gets it stored now).
  if (!manual && !before.pdfFileId) await invoicePdf(actor, invoiceId)
  return onceByKey(actor.userId, key, 'invoices.send', async (tx) => {
    const inv = await load(tx, invoiceId, true)
    requireIssued(inv)
    const draft = await invoiceMailDraft(tx, inv)
    const to = unique(input.to ?? (manual ? [] : draft.to))
    const cc = unique(input.cc ?? []).filter(a => !to.some(t => t.toLowerCase() === a.toLowerCase()))
    if (!manual) {
      if (!to.length) fail(400, 'recipients_required')
      const [f] = inv.pdfFileId ? await tx.select({ id: files.id }).from(files).where(eq(files.id, inv.pdfFileId)) : []
      if (!f) notFound()
      const queued = await enqueueDocumentMail(tx, {
        kind: 'invoice', to, cc, subject: input.subject ?? draft.subject, text: input.message ?? draft.message, fileId: f!.id, fileName: draft.attachmentName,
      })
      if (!queued) fail(409, 'mail_unavailable')
    }
    const sentAt = new Date()
    const [row] = await tx.update(invoices).set({ sentAt, sentTo: [...to, ...cc], sentVia: manual ? 'manual' : 'email', updatedAt: sentAt })
      .where(eq(invoices.id, inv.id)).returning()
    await audit(tx, actor, 'invoice.send', 'invoice', inv.id, { number: inv.number, via: manual ? 'manual' : 'email', recipients: to.length, cc: cc.length })
    return view(tx, row!)
  })
}
