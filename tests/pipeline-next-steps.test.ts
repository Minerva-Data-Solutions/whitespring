// v0.10.0 OR-3 (clients-pipeline 04): next steps with clients — who, when, notices, closing them, the board and Today.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, notifications, tasks } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { acceptInvitation } from '../server/services/invitations'
import { listActivities } from '../server/services/pipeline/activities'
import { createActivity } from '../server/services/pipeline/activities'
import { getBoard, moveStage, updateSales } from '../server/services/pipeline/board'
import { cancelStep, completeStep, convertStep, createStep, listSteps, runNextStepNotices, updateStep } from '../server/services/pipeline/next-steps'
import { createProject } from '../server/services/projects'
import { getToday } from '../server/services/today'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

// The installation time zone is Europe/Madrid by default: 2026-11-16 is CET (UTC+1).
const at = (local: string) => new Date(`${local}+01:00`)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  const acme = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
  return { admin, ana, bru, agent, botId: bot.agent.id, acme }
}
const notices = async (userId: string) => (await getDb().select().from(notifications).where(eq(notifications.userId, userId))).map(n => [n.kind, n.title]).sort()

describe('next steps (clients-pipeline OR-3)', () => {
  it('who does it: the sales owner by default, else the person creating it; never an agent', async () => {
    const { ana, bru, agent, botId, acme } = await setup()
    expect(await createStep(ana, acme.id, { title: 'Trucar', dueDate: '2026-11-20' })).toMatchObject({ assigneeId: ana.userId, assigneeName: 'Ana', clientName: 'Acme', status: 'open', dueTime: null })
    await expectFail(createStep(agent, acme.id, { title: 'x', dueDate: '2026-11-20' }), 400, 'validation_error') // no owner, an agent cannot be it
    await expectFail(createStep(ana, acme.id, { title: 'x', dueDate: '2026-11-20', assigneeId: botId }), 400, 'invalid_user')
    await updateSales(ana, acme.id, { salesOwnerId: bru.userId, version: 1 })
    const s = await createStep(agent, acme.id, { title: 'Enviar proposta', dueDate: '2026-11-21', dueTime: '10:30' })
    expect(s).toMatchObject({ assigneeId: bru.userId, dueTime: '10:30' })
    const trail = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, s.id), eq(auditEvents.action, 'next_step.create')))
    expect(trail[0]!.actorId).toBe(agent.userId)
  })

  it('notices: on the day at 08:00 or at its time, overdue the next morning, once per step and date', async () => {
    const { ana, bru, acme } = await setup()
    await createStep(ana, acme.id, { title: 'Sense hora', dueDate: '2026-11-16' })
    const timed = await createStep(ana, acme.id, { title: 'Amb hora', dueDate: '2026-11-16', dueTime: '15:00' })
    await createStep(ana, acme.id, { title: 'Demà', dueDate: '2026-11-17' })
    expect(await runNextStepNotices(at('2026-11-16T07:59:00'))).toBe(0)
    expect(await runNextStepNotices(at('2026-11-16T08:00:00'))).toBe(1)
    expect(await runNextStepNotices(at('2026-11-16T12:00:00'))).toBe(0)
    expect(await runNextStepNotices(at('2026-11-16T15:05:00'))).toBe(1)
    expect(await notices(ana.userId)).toEqual([['next_step', 'Amb hora · Acme'], ['next_step', 'Sense hora · Acme']])
    // the next morning: both still open are overdue (once), tomorrow's is due
    expect(await runNextStepNotices(at('2026-11-17T08:00:00'))).toBe(3)
    expect(await runNextStepNotices(at('2026-11-17T09:00:00'))).toBe(0)
    // a new date (and a new person) notifies again; a closed step never
    const moved = await updateStep(ana, timed.id, { version: timed.version, dueDate: '2026-11-18', assigneeId: bru.userId })
    await expectFail(updateStep(ana, timed.id, { version: timed.version, title: 'x' }), 409, 'stale')
    const late = await listSteps(ana, { assigneeId: ana.userId })
    for (const s of late.filter(s => s.dueDate === '2026-11-16')) await cancelStep(ana, s.id, { version: s.version })
    expect(await runNextStepNotices(at('2026-11-18T08:00:00'))).toBe(1) // «Demà» overdue for Ana
    expect(await runNextStepNotices(at('2026-11-18T14:59:00'))).toBe(0)
    expect(await runNextStepNotices(at('2026-11-18T15:00:00'))).toBe(1) // «Amb hora» due for Bru, at its time
    expect(await notices(bru.userId)).toEqual([['next_step', 'Amb hora · Acme']])
    const trail = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, moved.id), eq(auditEvents.action, 'next_step.update')))
    expect(trail[0]!.changes).toMatchObject({ assignee: { from: ana.userId, to: bru.userId }, dueDate: { from: '2026-11-16', to: '2026-11-18' } })
  })

  it('done with a note → a note on the timeline and the next step at once; cancel; closed steps stay closed', async () => {
    const { ana, acme } = await setup()
    const s = await createStep(ana, acme.id, { title: 'Enviar proposta', dueDate: '2026-11-20' })
    const { step, next } = await completeStep(ana, s.id, { version: s.version, note: 'Enviada, **contents**', next: { title: 'Trucar per resposta', dueDate: '2026-11-27' } })
    expect(step).toMatchObject({ status: 'done', state: null })
    expect(step.activityId).not.toBeNull()
    expect(next).toMatchObject({ title: 'Trucar per resposta', status: 'open', assigneeId: ana.userId })
    const tl = await listActivities(ana, acme.id)
    expect(tl.map(a => [a.kind, a.subject, a.body])).toEqual([['note', 'Enviar proposta', 'Enviada, **contents**']])
    await expectFail(completeStep(ana, s.id, { version: step.version }), 409, 'next_step_closed')
    const c = await cancelStep(ana, next!.id, { version: next!.version, reason: 'Ja han respost' })
    expect(c).toMatchObject({ status: 'cancelled', cancelReason: 'Ja han respost' })
    expect(await listSteps(ana, { clientId: acme.id })).toEqual([])
    expect((await listSteps(ana, { clientId: acme.id, status: ['done', 'cancelled'] })).length).toBe(2)
  })

  it('becomes a task in a project the person can see; created with a meeting or a stage move', async () => {
    const { admin, ana, bru, acme } = await setup()
    const area = await createArea(admin, { name: 'Privada', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const project = await createProject(ana, { areaId: area.id, clientId: acme.id, name: 'Web' })
    const s = await createStep(ana, acme.id, { title: 'Preparar kick-off', dueDate: '2026-11-20' })
    await expectFail(convertStep(bru, s.id, { version: s.version, projectId: project.id }), 404) // Bru does not see it
    const done = await convertStep(ana, s.id, { version: s.version, projectId: project.id })
    const [task] = await getDb().select().from(tasks).where(eq(tasks.id, done.taskId!))
    expect(task).toMatchObject({ title: 'Preparar kick-off', assigneeId: ana.userId, dueDate: '2026-11-20', projectId: project.id })
    expect(done.status).toBe('done')
    await createActivity(ana, acme.id, { kind: 'meeting', body: 'Bona reunió', nextStep: { title: 'Enviar acta', dueDate: '2026-11-19' } })
    await moveStage(ana, acme.id, { stage: 'on_hold', version: 1, nextStep: { title: 'Reprendre el contacte', dueDate: '2027-01-15' } })
    expect((await listSteps(ana, { clientId: acme.id })).map(x => x.title)).toEqual(['Enviar acta', 'Reprendre el contacte'])
  })

  it('the board shows the nearest open step with its state; Today lists mine; client users never reach them', async () => {
    const { admin, ana, bru, acme } = await setup()
    const today = (await getToday(ana)).today
    await createStep(ana, acme.id, { title: 'Més endavant', dueDate: '2099-01-01' })
    await createStep(ana, acme.id, { title: 'Avui', dueDate: today })
    await createStep(ana, acme.id, { title: 'D\'en Bru', dueDate: today, assigneeId: bru.userId })
    const card = (await getBoard(ana)).stages.find(s => s.stage === 'prospect')!.clients[0]!
    expect(card.nextStep).toMatchObject({ title: 'Avui', state: 'today' })
    await createStep(ana, acme.id, { title: 'Endarrerit', dueDate: '2020-01-01' })
    expect((await getBoard(ana)).stages[0]!.clients[0]!.nextStep).toMatchObject({ title: 'Endarrerit', state: 'overdue' })
    expect((await getToday(ana)).nextSteps.map(s => [s.title, s.state])).toEqual([['Endarrerit', 'overdue'], ['Avui', 'today']])
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const carla = await loadActor((await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(listSteps(carla, { clientId: acme.id }), 403)
    await expectFail(createStep(carla, acme.id, { title: 'x', dueDate: today }), 403)
  })
})
