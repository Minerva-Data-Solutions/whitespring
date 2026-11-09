import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { session, user } from '../server/database/schema'
import { getAuth } from '../server/services/auth'
import { acceptInvitation, createBootstrapInvitation, createInvitation, revokeInvitation } from '../server/services/invitations'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const signIn = (email: string, password: string) =>
  getAuth().api.signInEmail({ body: { email, password }, asResponse: true })

describe('first admin bootstrap (B17)', () => {
  it('creates an admin through a single-use link only while no admin exists', async () => {
    const { token } = await createBootstrapInvitation()
    const { userId } = await acceptInvitation({ token, name: 'Owner', email: 'owner@example.test', password: 'a-long-password' })
    const [u] = await getDb().select().from(user).where(eq(user.id, userId))
    expect(u!.role).toBe('admin')
    await expectFail(createBootstrapInvitation(), 409, 'admin_exists')
    await expectFail(acceptInvitation({ token, name: 'Again', email: 'x@example.test', password: 'a-long-password' }), 400, 'invitation_invalid')
  })

  it('a bootstrap link bound to an email only accepts that email', async () => {
    const { token } = await createBootstrapInvitation({ email: 'Owner@Example.test' })
    const { email } = await acceptInvitation({ token, name: 'Owner', email: 'someone-else@example.test', password: 'a-long-password' })
    expect(email).toBe('owner@example.test')
  })

  it('allows only one pending bootstrap link unless replaced', async () => {
    const first = await createBootstrapInvitation()
    await expectFail(createBootstrapInvitation(), 409, 'bootstrap_pending')
    const second = await createBootstrapInvitation({ replace: true })
    await expectFail(acceptInvitation({ token: first.token, name: 'A', email: 'a@example.test', password: 'a-long-password' }), 400, 'invitation_invalid')
    await acceptInvitation({ token: second.token, name: 'B', email: 'b@example.test', password: 'a-long-password' })
  })

  it('refuses a stale bootstrap link once another admin exists', async () => {
    const { token } = await createBootstrapInvitation()
    await makeUser('admin')
    await expectFail(acceptInvitation({ token, name: 'Late', email: 'late@example.test', password: 'a-long-password' }), 400, 'invitation_invalid')
  })
})

describe('invitations (B18)', () => {
  it('lets an invited member sign in, once', async () => {
    const admin = await makeUser('admin')
    const { token } = await createInvitation(admin, { email: 'ana@example.test', role: 'member' })
    await acceptInvitation({ token, name: 'Ana', password: 'a-long-password' })
    expect((await signIn('ana@example.test', 'a-long-password')).status).toBe(200)
    await expectFail(acceptInvitation({ token, name: 'Ana 2', password: 'a-long-password' }), 400, 'invitation_invalid')
  })

  it('rejects revoked invitations and an existing email with the same generic error', async () => {
    const admin = await makeUser('admin')
    const revoked = await createInvitation(admin, { role: 'member' })
    await revokeInvitation(admin, revoked.id)
    await expectFail(acceptInvitation({ token: revoked.token, name: 'X', email: 'x@example.test', password: 'a-long-password' }), 400, 'invitation_invalid')
    const dup = await createInvitation(admin, { role: 'member' })
    const [existing] = await getDb().select().from(user).where(eq(user.id, admin.userId))
    await expectFail(acceptInvitation({ token: dup.token, name: 'X', email: existing!.email, password: 'a-long-password' }), 400, 'invitation_invalid')
    // released: the link still works with another email
    await acceptInvitation({ token: dup.token, name: 'Y', email: 'y@example.test', password: 'a-long-password' })
  })

  it('only admins invite', async () => {
    const member = await makeUser('member')
    await expectFail(createInvitation(member, { role: 'member' }), 403)
  })

  it('has no public sign-up', async () => {
    const res = await getAuth().handler(new Request('http://localhost:3000/api/auth/sign-up/email', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({ email: 'open@example.test', password: 'a-long-password', name: 'Open' }),
    }))
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(await getDb().select().from(user).where(eq(user.email, 'open@example.test'))).toHaveLength(0)
  })

  it('deactivated users cannot sign in', async () => {
    const admin = await makeUser('admin')
    const { token } = await createInvitation(admin, { email: 'bo@example.test', role: 'member' })
    const { userId } = await acceptInvitation({ token, name: 'Bo', password: 'a-long-password' })
    await getDb().update(user).set({ banned: true }).where(eq(user.id, userId))
    expect((await signIn('bo@example.test', 'a-long-password')).status).not.toBe(200)
    expect(await getDb().select().from(session).where(eq(session.userId, userId))).toHaveLength(0)
  })
})
