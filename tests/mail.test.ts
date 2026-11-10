// v0.5.0 OR-1: optional email (outbox) and recoverable access (product/specs/us-diari.md).
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { account, auditEvents, emailOutbox, session } from '../server/database/schema'
import { getAuth } from '../server/services/auth'
import { createAgent } from '../server/services/agents'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { acceptInvitation, createInvitation } from '../server/services/invitations'
import { processOutbox, smtpConfig } from '../server/services/mail'
import { completePasswordReset, createResetLink, peekPasswordReset, requestPasswordReset } from '../server/services/password-reset'
import { loadActor } from '../server/services/access/actor'
import { expectFail, makeUser, resetDb } from './helpers'

const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
function withSmtp() { Object.assign(process.env, SMTP) }
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })
beforeEach(resetDb)

/** A person with a real credential account (via an accepted invitation). */
async function person(email = 'ana@example.test', role: 'member' | 'admin' = 'member') {
  const admin = await makeUser('admin', 'Admin')
  const { token } = await createInvitation(admin, { email, role })
  const { userId } = await acceptInvitation({ token, name: 'Ana', password: 'first-password-1' })
  return { admin, userId: userId!, email }
}
async function passwordMatches(userId: string, password: string) {
  const [a] = await getDb().select().from(account).where(eq(account.userId, userId))
  return (await getAuth().$context).password.verify({ hash: a!.password!, password })
}
const sent: { to: string, subject: string, text: string }[] = []
const fakeTransport = { sendMail: async (m: { to: string, subject: string, text: string }) => { sent.push(m); return {} } }

describe('OR-1 email outbox', () => {
  it('SMTP is optional: without it nothing is queued and smtpConfig is null', async () => {
    expect(smtpConfig()).toBeNull()
    const { admin } = await person()
    await createInvitation(admin, { email: 'x@example.test', role: 'member' })
    expect(await getDb().select().from(emailOutbox)).toEqual([])
    withSmtp()
    expect(smtpConfig()).toMatchObject({ host: 'smtp.test', port: 2525, from: 'Whitespring <no-reply@example.test>' })
  })

  it('invitations with an email are queued and sent outside the request; failures are retried, then given up', async () => {
    withSmtp()
    const admin = await makeUser('admin', 'Admin')
    const inv = await createInvitation(admin, { email: 'mia@example.test', role: 'member' })
    expect(inv.emailed).toBe(true)
    sent.length = 0
    expect(await processOutbox(fakeTransport)).toBe(1)
    expect(sent[0]).toMatchObject({ to: 'mia@example.test' })
    expect(sent[0]!.text).toContain(`/invite/${inv.token}`)
    const [row] = await getDb().select().from(emailOutbox)
    expect(row).toMatchObject({ status: 'sent', attempts: 1 })

    await createInvitation(admin, { email: 'bob@example.test', role: 'member' })
    const failing = { sendMail: async () => { throw new Error('boom 550 secret-detail') } }
    for (let i = 0; i < 5; i++) {
      await getDb().update(emailOutbox).set({ nextAttemptAt: new Date(0) }).where(eq(emailOutbox.status, 'pending'))
      await processOutbox(failing)
    }
    const [failed] = await getDb().select().from(emailOutbox).where(eq(emailOutbox.to, 'bob@example.test'))
    expect(failed).toMatchObject({ status: 'failed', attempts: 5 })
  })

  it('client invitations are emailed too', async () => {
    withSmtp()
    const admin = await makeUser('admin', 'Admin')
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const inv = await inviteClientUser(admin, acme.id, { email: 'carla@acme.test', allProjects: true })
    expect(inv.emailed).toBe(true)
    sent.length = 0
    await processOutbox(fakeTransport)
    expect(sent[0]!.text).toContain('Acme')
  })
})

describe('OR-1 password reset', () => {
  it('self-service by email: same answer for every address; only active people with a password get a link', async () => {
    const { userId, email } = await person()
    withSmtp()
    await requestPasswordReset('nobody@example.test')
    await requestPasswordReset(email.toUpperCase())
    sent.length = 0
    await processOutbox(fakeTransport)
    expect(sent.map(m => m.to)).toEqual([email])
    const token = /\/reset\/([\w-]+)/.exec(sent[0]!.text)![1]!
    expect(await peekPasswordReset(token)).toMatchObject({ email })
    await getDb().insert(session).values({ id: 's1', token: 'st1', userId, expiresAt: new Date(Date.now() + 86400_000) })
    await completePasswordReset(token, 'a-brand-new-password')
    expect(await passwordMatches(userId, 'a-brand-new-password')).toBe(true)
    expect(await getDb().select().from(session).where(eq(session.userId, userId))).toEqual([]) // sessions closed
    await expectFail(completePasswordReset(token, 'another-password-1'), 400, 'reset_invalid') // single use
  })

  it('without SMTP the request does nothing (and says the same)', async () => {
    const { email } = await person()
    await requestPasswordReset(email)
    expect(await getDb().select().from(emailOutbox)).toEqual([])
  })

  it('the admin generates a one-hour link for a person; expired links fail; it is audited', async () => {
    const { admin, userId } = await person()
    const link = await createResetLink(admin, userId)
    expect(link.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 3600_000 + 1000)
    await expectFail(completePasswordReset(link.token, 'short'), 400, 'weak_password')
    await completePasswordReset(link.token, 'reset-by-admin-1')
    expect(await passwordMatches(userId, 'reset-by-admin-1')).toBe(true)
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, userId))).map(e => e.action)
    expect(actions).toEqual(expect.arrayContaining(['password_reset.link', 'password_reset.complete']))

    const old = await createResetLink(admin, userId)
    const { passwordResets } = await import('../server/database/schema')
    await getDb().update(passwordResets).set({ expiresAt: new Date(Date.now() - 1000) })
    await expectFail(completePasswordReset(old.token, 'whatever-password-1'), 400, 'reset_invalid')
  })

  it('who may generate links: admins for anyone with a password; publishers for client users; never agents', async () => {
    const { admin, userId } = await person()
    const member = await loadActor(userId)
    await expectFail(createResetLink(member, admin.userId), 403, 'forbidden')
    const { agent } = await createAgent(admin, { name: 'Bot', scope: 'read', expiresInDays: 1 })
    await expectFail(createResetLink(admin, agent.id), 400, 'invalid_user')

    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const { userId: clientId } = await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'client-password-1' })
    const publisher = await makeUser('member', 'Pub')
    const { internalMemberships } = await import('../server/database/schema')
    await getDb().update(internalMemberships).set({ canPublish: true }).where(eq(internalMemberships.userId, publisher.userId))
    const pub = await loadActor(publisher.userId)
    await createResetLink(pub, clientId!) // client user: OK for publishers
    await expectFail(createResetLink(pub, userId), 403, 'forbidden') // internal person: admin only
  })
})
