// us-diari OR-7: portal ready for a pilot — client emails on publication and a configurable terms/privacy text.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { emailOutbox } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { addVersion, createDeliverable, publishVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { createProject, getProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { getLegal, getPublicSettings, updateSettings } from '../server/services/settings'
import { createUpdate, publishUpdate } from '../server/services/updates'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const area = await createArea(admin, { name: 'Studio', visibility: 'all_internal' })
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id })
  const app = await createProject(admin, { areaId: area.id, name: 'Acme app', clientId: acme.id })
  for (const p of [web, app]) await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
  const all = await inviteClientUser(admin, acme.id, { allProjects: true })
  await acceptInvitation({ token: all.token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })
  const one = await inviteClientUser(admin, acme.id, { allProjects: false, projectIds: [app.id] })
  const { userId: pere } = await acceptInvitation({ token: one.token, name: 'Pere', email: 'pere@acme.test', password: 'a-long-password-1' })
  Object.assign(process.env, SMTP) // after the invitations, so only publication mails are queued below
  return { admin, acme, web, app, pere: pere! }
}
const outbox = async () => (await getDb().select().from(emailOutbox)).map(m => ({ to: m.to, kind: m.kind, subject: m.subject, text: m.text }))

describe('pilot readiness (us-diari 06)', () => {
  it('publishing an update or a version emails exactly the client users who see that project, without drafts', async () => {
    const { admin, web, app } = await setup()
    const up = await createUpdate(admin, web.id, { title: 'Setmana 1', body: 'INTERNAL-DRAFT-BODY' })
    expect(await outbox()).toEqual([]) // drafts never mail
    await publishUpdate(admin, up.id, up.version)
    let mails = await outbox()
    expect(mails.map(m => [m.to, m.kind])).toEqual([['carla@acme.test', 'clientPublished']]) // Pere only sees «Acme app»
    expect(mails[0]!.subject).toContain('Acme web')
    expect(mails[0]!.text).toContain('· Setmana 1')
    expect(mails[0]!.text).toContain(`/portal/projects/${web.id}`)
    expect(mails[0]!.text).not.toContain('INTERNAL-DRAFT-BODY')

    await getDb().delete(emailOutbox)
    const d = await createDeliverable(admin, app.id, { title: 'Brand book', description: 'INTERNAL-DESCRIPTION' })
    const v = await addVersion(admin, d.id, { note: 'First cut' })
    await publishVersion(admin, v.id)
    mails = await outbox()
    expect(mails.map(m => m.to).sort()).toEqual(['carla@acme.test', 'pere@acme.test'])
    expect(mails[0]!.text).toContain('Brand book (v1)')
    expect(mails.some(m => m.text.includes('INTERNAL-DESCRIPTION') || m.text.includes('First cut'))).toBe(false)
  })

  it('revoked access, a portal turned off or no SMTP: no mail', async () => {
    const { admin, acme, web, app, pere } = await setup()
    await revokeClientAccess(admin, acme.id, pere)
    await setProjectPortal(admin, web.id, { version: (await getProject(admin, web.id)).version, enabled: false })
    const u1 = await createUpdate(admin, web.id, { body: 'x' })
    await publishUpdate(admin, u1.id, u1.version)
    const u2 = await createUpdate(admin, app.id, { body: 'y' })
    await publishUpdate(admin, u2.id, u2.version)
    expect((await outbox()).map(m => m.to)).toEqual(['carla@acme.test'])
    for (const k of Object.keys(SMTP)) delete process.env[k]
    const u3 = await createUpdate(admin, app.id, { body: 'z' })
    await publishUpdate(admin, u3.id, u3.version)
    expect(await outbox()).toHaveLength(1)
  })

  it('terms and privacy text: admin-only, public, rendered safely; empty hides the links', async () => {
    const admin = await makeUser('admin')
    const ana = await makeUser('member')
    expect(await getLegal()).toMatchObject({ html: null, updatedAt: null })
    expect((await getPublicSettings()).hasLegal).toBe(false)
    await expectFail(updateSettings(ana, { legalText: 'x' }), 403)
    await updateSettings(admin, { legalText: '## Privacitat\n\n<script>alert(1)</script> [web](https://example.test) [x](javascript:alert(1))' })
    const legal = await getLegal()
    expect(legal.html).toContain('<h2>Privacitat</h2>')
    expect(legal.html).toContain('&lt;script&gt;')
    expect(legal.html).not.toContain('href="javascript')
    expect(legal.updatedAt).toBeInstanceOf(Date)
    expect((await getPublicSettings()).hasLegal).toBe(true)
    await updateSettings(admin, { legalText: '   ' })
    expect((await getPublicSettings()).hasLegal).toBe(false)
  })
})
