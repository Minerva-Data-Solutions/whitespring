// Optional email (v0.5.0, us-diari ticket 01). No SMTP configured = nothing is queued and the app works as before
// (links are shared by hand). Mails are written to an outbox inside the caller's transaction and sent by a worker,
// so a mail failure never fails the action; failures are retried with backoff and never logged with content.
import { access } from 'node:fs/promises'
import { and, asc, eq, gt, inArray, isNull, lte, sql } from 'drizzle-orm'
import { createTransport } from 'nodemailer'
import ca from '../../i18n/locales/ca.json'
import { getDb, type DbOrTx } from '../database'
import { emailOutbox, files, invitations } from '../database/schema'
import { filePath } from './files'
import { portalRecipients } from './portal/readers'
import { getSettings } from './settings'

export interface SmtpConfig { host: string, port: number, secure: boolean, user?: string, password?: string, from: string }

export function smtpConfig(env: Record<string, string | undefined> = process.env): SmtpConfig | null {
  if (!env.SMTP_HOST) return null
  const port = Number(env.SMTP_PORT ?? 587)
  return {
    host: env.SMTP_HOST, port, secure: env.SMTP_SECURE === 'true' || port === 465,
    user: env.SMTP_USER || undefined, password: env.SMTP_PASSWORD || undefined,
    from: env.SMTP_FROM || `Whitespring <no-reply@${env.SMTP_HOST}>`,
  }
}

type MailKey = 'invite' | 'clientInvite' | 'reset' | 'notification' | 'clientPublished' | 'clientReply' | 'clientComment' | 'clientReminder'
/** Mails about a project to a client user (the last two are no longer queued, but may still be waiting). */
const PORTAL_MAILS: string[] = ['clientPublished', 'clientReply', 'clientComment', 'clientReminder', 'clientUpdate', 'clientVersion']
/** A template with its `{name}` placeholders filled (unknown ones left empty). */
export const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')

/** What a queued mail depends on, checked again before sending. */
type MailSubject = { readerId: string, projectId: string } | { invitationId: string }

/**
 * Queue a templated mail if SMTP is configured. Returns whether it was queued. A portal mail names its reader and
 * project: without them, or once that reader no longer sees the project, it is never sent.
 */
export async function enqueueMail(db: DbOrTx, kind: MailKey, to: string, vars: Record<string, string>, about?: MailSubject) {
  if (!smtpConfig()) return false
  const { brandName } = await getSettings(db)
  const v = { brand: brandName, ...vars }
  const m = ca.mail as Record<string, string>
  await db.insert(emailOutbox).values({
    to, kind, ...about,
    subject: fill(m[`${kind}Subject`]!, v),
    text: `${fill(m[`${kind}Text`]!, v)}\n\n${fill(m.footer!, v)}\n`,
  })
  return true
}

/**
 * A document sent to a client (OR-7: an invoice's PDF; quotes in OR-8). Subject and text are the ones the person wrote
 * (or accepted); only the brand footer is added. The attachment is a reference to a stored file, read from disk by the
 * worker when sending. Returns whether it was queued (false without SMTP: the caller decides what that means).
 */
export async function enqueueDocumentMail(db: DbOrTx, m: { kind: 'invoice' | 'quote', to: string[], cc: string[], subject: string, text: string, fileId: string, fileName: string }) {
  if (!smtpConfig()) return false
  const { brandName } = await getSettings(db)
  await db.insert(emailOutbox).values({
    kind: m.kind, to: m.to.join(', '), cc: m.cc.length ? m.cc.join(', ') : null,
    subject: m.subject,
    text: `${m.text.trimEnd()}\n\n${fill((ca.mail as Record<string, string>).footer!, { brand: brandName })}\n`,
    attachmentFileId: m.fileId, attachmentName: m.fileName,
  })
  return true
}

export interface MailAttachment { filename: string, path: string, contentType: string }
export interface MailMessage { from: string, to: string, cc?: string, subject: string, text: string, attachments?: MailAttachment[] }
export interface MailTransport { sendMail: (m: MailMessage) => Promise<unknown> }
const MAX_ATTEMPTS = 5

function defaultTransport(): MailTransport | null {
  const c = smtpConfig()
  if (!c) return null
  return createTransport({ host: c.host, port: c.port, secure: c.secure, ...(c.user ? { auth: { user: c.user, pass: c.password } } : {}) }) as MailTransport
}

/** The stored file of an outbox row, as a nodemailer attachment streamed from disk; null when it no longer exists. */
async function attachmentOf(db: DbOrTx, fileId: string, filename: string): Promise<MailAttachment[] | null> {
  const [f] = await db.select({ storageKey: files.storageKey, mimeType: files.mimeType }).from(files).where(eq(files.id, fileId))
  if (!f) return null
  const path = filePath(f.storageKey)
  if (!await access(path).then(() => true, () => false)) return null
  return [{ filename, path, contentType: f.mimeType }]
}

/** Cancels the unsent mail of invitations that stop being valid. One being sent right now is left to the worker. */
export async function dropInvitationMail(db: DbOrTx, invitationIds: string[]) {
  if (!invitationIds.length) return
  const unsent = db.select({ id: emailOutbox.id }).from(emailOutbox)
    .where(and(eq(emailOutbox.status, 'pending'), inArray(emailOutbox.invitationId, invitationIds))).for('update', { skipLocked: true })
  await db.update(emailOutbox).set({ status: 'dropped', updatedAt: new Date() }).where(inArray(emailOutbox.id, unsent))
}

/** Whether what a due mail is about still stands. */
async function stillWanted(db: DbOrTx, m: typeof emailOutbox.$inferSelect) {
  if (m.invitationId) {
    const [open] = await db.select({ id: invitations.id }).from(invitations)
      .where(and(eq(invitations.id, m.invitationId), isNull(invitations.usedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())))
    return !!open
  }
  if (!PORTAL_MAILS.includes(m.kind)) return true
  return !!m.projectId && (await portalRecipients(db, m.projectId)).some(r => r.id === m.readerId)
}

/** Send due mails (at most `limit`). Rows are locked with SKIP LOCKED so several replicas never send twice. */
export async function processOutbox(transport: MailTransport | null = defaultTransport(), limit = 10) {
  const from = smtpConfig()?.from
  if (!transport || !from) return 0
  let sent = 0
  await getDb().transaction(async (tx) => {
    const due = await tx.select().from(emailOutbox)
      .where(and(eq(emailOutbox.status, 'pending'), lte(emailOutbox.nextAttemptAt, sql`now()`)))
      .orderBy(asc(emailOutbox.createdAt)).limit(limit).for('update', { skipLocked: true })
    for (const m of due) {
      if (!await stillWanted(tx, m)) {
        await tx.update(emailOutbox).set({ status: 'dropped', updatedAt: new Date() }).where(eq(emailOutbox.id, m.id))
        continue
      }
      const attempts = m.attempts + 1
      try {
        const attachments = m.attachmentFileId ? await attachmentOf(tx, m.attachmentFileId, m.attachmentName!) : undefined
        if (attachments === null) {
          // The file is gone: retrying cannot help, and a document mail is never sent without its attachment.
          await tx.update(emailOutbox).set({ status: 'failed', attempts, lastError: 'attachment_missing', updatedAt: new Date() }).where(eq(emailOutbox.id, m.id))
          console.error('[mail] attachment missing', { id: m.id, kind: m.kind })
          continue
        }
        await transport.sendMail({ from, to: m.to, ...(m.cc ? { cc: m.cc } : {}), subject: m.subject, text: m.text, ...(attachments ? { attachments } : {}) })
        await tx.update(emailOutbox).set({ status: 'sent', attempts, sentAt: new Date(), lastError: null, updatedAt: new Date() }).where(eq(emailOutbox.id, m.id))
        sent++
      }
      catch (err) {
        // Only an error class/code: SMTP messages can echo addresses or content.
        const code = String((err as { code?: string, responseCode?: number }).code ?? (err as { responseCode?: number }).responseCode ?? 'send_failed').slice(0, 40)
        await tx.update(emailOutbox).set({
          attempts, lastError: code, updatedAt: new Date(),
          ...(attempts >= MAX_ATTEMPTS ? { status: 'failed' as const } : { nextAttemptAt: new Date(Date.now() + 2 ** attempts * 60_000) }),
        }).where(eq(emailOutbox.id, m.id))
        console.error('[mail] send failed', { id: m.id, kind: m.kind, attempts, code })
      }
    }
  })
  return sent
}
