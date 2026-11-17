// v0.10.0 OR-2 (clients-pipeline): the client's timeline of meetings, calls, notes and pasted emails.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient, saveContact } from '../server/services/clients'
import { acceptInvitation } from '../server/services/invitations'
import { archiveActivity, createActivity, listActivities, stageHistory, updateActivity } from '../server/services/pipeline/activities'
import { moveStage } from '../server/services/pipeline/board'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  const acme = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
  const other = await saveClient(ana, { name: 'Globex', locale: 'ca', status: 'active' })
  const marta = await saveContact(ana, acme.id, { name: 'Marta (Acme)', email: 'marta@acme.test' })
  const pol = await saveContact(ana, other.id, { name: 'Pol (Globex)' })
  return { admin, ana, bru, agent, botId: bot.agent.id, acme, other, marta, pol }
}

describe('client timeline (clients-pipeline OR-2)', () => {
  it('a meeting with people of the team and contacts of the client, rendered safely, newest first', async () => {
    const { ana, bru, acme, marta } = await setup()
    await createActivity(ana, acme.id, { kind: 'note', body: 'Primera nota', occurredAt: new Date('2026-11-01T10:00:00Z') })
    const m = await createActivity(ana, acme.id, {
      kind: 'meeting', occurredAt: new Date('2026-11-10T09:00:00Z'), subject: 'Kick-off',
      body: '**Acords:** proposta abans de divendres <script>alert(1)</script> ![x](https://x.test/i.png)', userIds: [ana.userId, bru.userId], contactIds: [marta.id],
    })
    expect(m).toMatchObject({ kind: 'meeting', subject: 'Kick-off', authorName: 'Ana', authorKind: 'person', canEdit: true, users: [{ name: 'Ana' }, { name: 'Bru' }], contacts: [{ name: 'Marta (Acme)' }] })
    expect(m.bodyHtml).toContain('<strong>Acords:</strong>')
    expect(m.bodyHtml).not.toContain('<script>')
    expect(m.bodyHtml).not.toContain('<img')
    const list = await listActivities(bru, acme.id)
    expect(list.map(a => a.kind)).toEqual(['meeting', 'note'])
    expect(list[0]!.canEdit).toBe(false) // Bru is not the author
    expect((await listActivities(bru, acme.id, { kind: ['note'] })).map(a => a.body)).toEqual(['Primera nota'])
  })

  it('attendees must be active people of the team and contacts of this client; emails only carry a direction', async () => {
    const { ana, acme, pol, botId } = await setup()
    await expectFail(createActivity(ana, acme.id, { kind: 'meeting', body: 'x', contactIds: [pol.id] }), 400, 'validation_error')
    await expectFail(createActivity(ana, acme.id, { kind: 'call', body: 'x', userIds: [botId] }), 400, 'validation_error')
    await expectFail(createActivity(ana, acme.id, { kind: 'note', body: 'x', emailDirection: 'sent' }), 400, 'validation_error')
    const e = await createActivity(ana, acme.id, { kind: 'email', subject: 'Re: pressupost', body: 'Bon dia…', emailDirection: 'received' })
    expect(e).toMatchObject({ kind: 'email', emailDirection: 'received' })
  })

  it('only the author or an admin edits or archives; edits are audited without the text; archived entries are kept', async () => {
    const { admin, ana, bru, acme } = await setup()
    const n = await createActivity(ana, acme.id, { kind: 'call', body: 'Trucada curta' })
    await expectFail(updateActivity(bru, n.id, { version: n.version, body: 'canviat' }), 403)
    const fixed = await updateActivity(ana, n.id, { version: n.version, body: 'Trucada curta: volen pressupost' })
    expect(fixed).toMatchObject({ body: 'Trucada curta: volen pressupost', version: 2 })
    await expectFail(updateActivity(ana, n.id, { version: 1, body: 'x' }), 409, 'stale')
    const byAdmin = await updateActivity(admin, n.id, { version: 2, subject: 'Trucada' })
    const gone = await archiveActivity(ana, n.id, { version: byAdmin.version })
    expect(gone.archivedAt).not.toBeNull()
    await expectFail(updateActivity(admin, n.id, { version: gone.version, body: 'x' }), 409, 'activity_archived')
    expect(await listActivities(ana, acme.id)).toEqual([])
    expect((await listActivities(ana, acme.id, { includeArchived: true })).map(a => a.id)).toEqual([n.id])
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, n.id))
    expect(trail.map(t => t.action).sort()).toEqual(['activity.archive', 'activity.create', 'activity.update', 'activity.update'])
    expect(JSON.stringify(trail)).not.toContain('volen pressupost')
  })

  it('agents log activity as themselves; client users never reach the timeline; the stage history comes from the audit', async () => {
    const { admin, ana, agent, acme } = await setup()
    const a = await createActivity(agent, acme.id, { kind: 'note', body: 'Resum de la conversa' })
    expect(a).toMatchObject({ authorKind: 'agent', authorName: 'Ajudant', canEdit: true })
    expect((await listActivities(ana, acme.id))[0]!.canEdit).toBe(false)
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const carla = await loadActor((await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(listActivities(carla, acme.id), 403)
    await expectFail(createActivity(carla, acme.id, { kind: 'note', body: 'x' }), 403)
    await moveStage(ana, acme.id, { stage: 'talking', version: 1 })
    await moveStage(ana, acme.id, { stage: 'lost', lostReason: 'price', version: 2 })
    expect((await stageHistory(ana, acme.id)).map(h => [h.from, h.to, h.reason, h.actorName])).toEqual([['prospect', 'talking', null, 'Ana'], ['talking', 'lost', 'price', 'Ana']])
    await expectFail(stageHistory(carla, acme.id), 403)
    const created = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, a.id), eq(auditEvents.action, 'activity.create')))
    expect(created[0]!.actorId).toBe(agent.userId)
  })
})
