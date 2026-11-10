// Optional email (v0.5.0, us-diari ticket 01). No SMTP configured = nothing is queued and the app works as before
// (links are shared by hand). Mails are written to an outbox inside the caller's transaction and sent by a worker,
// so a mail failure never fails the action; failures are retried with backoff and never logged with content.
import { and, asc, eq, lte, sql } from 'drizzle-orm'
import { createTransport } from 'nodemailer'
import ca from '../../i18n/locales/ca.json'
import { getDb, type DbOrTx } from '../database'
import { emailOutbox } from '../database/schema'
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

type MailKey = 'invite' | 'clientInvite' | 'reset' | 'notification' | 'clientUpdate' | 'clientVersion' | 'clientReply'
const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')

/** Queue a templated mail if SMTP is configured. Returns whether it was queued. */
export async function enqueueMail(db: DbOrTx, kind: MailKey, to: string, vars: Record<string, string>) {
  if (!smtpConfig()) return false
  const { brandName } = await getSettings(db)
  const v = { brand: brandName, ...vars }
  const m = ca.mail as Record<string, string>
  await db.insert(emailOutbox).values({
    to, kind,
    subject: fill(m[`${kind}Subject`]!, v),
    text: `${fill(m[`${kind}Text`]!, v)}\n\n${fill(m.footer!, v)}\n`,
  })
  return true
}

export interface MailTransport { sendMail: (m: { from: string, to: string, subject: string, text: string }) => Promise<unknown> }
const MAX_ATTEMPTS = 5

function defaultTransport(): MailTransport | null {
  const c = smtpConfig()
  if (!c) return null
  return createTransport({ host: c.host, port: c.port, secure: c.secure, ...(c.user ? { auth: { user: c.user, pass: c.password } } : {}) }) as MailTransport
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
      const attempts = m.attempts + 1
      try {
        await transport.sendMail({ from, to: m.to, subject: m.subject, text: m.text })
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
