// visual-redesign OR-2: risk with the signals the owner kept — hours against the budget (80 / 100 %), past due with
// open work, blocks and the client, inactivity — and «Ho sé…» with an optional note only finance reads.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { internalMemberships, timeEntries } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { acknowledgeSignal } from '../server/services/health/acks'
import { getProjectHealth } from '../server/services/health/check'
import { createProject } from '../server/services/projects'
import { getSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { addDays, toZoned } from '../shared/utils/tz'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const DAY = 86_400_000
async function today() { return toZoned(new Date(), (await getSettings()).timezone).date }
async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const fin = await makeUser('member', 'Fina')
  await getDb().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, fin.userId))
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  for (const u of [admin, ana, fin]) await setAreaMember(admin, area.id, u.userId, true)
  return { admin, ana, fin: await loadActor(fin.userId), area }
}
/** Closed sessions go back in time one after another (never overlapping); an open one runs since `minutes` ago. */
let cursor = Date.now() - DAY
async function minutesOn(userId: string, taskId: string, minutes: number, open = false) {
  if (open) {
    await getDb().insert(timeEntries).values({ userId, taskId, startedAt: new Date(Date.now() - minutes * 60_000), endedAt: null, source: 'manual' })
    return
  }
  cursor -= minutes * 60_000 + 60_000
  await getDb().insert(timeEntries).values({ userId, taskId, startedAt: new Date(cursor), endedAt: new Date(cursor + minutes * 60_000), source: 'manual' })
}
const signal = (h: Awaited<ReturnType<typeof getProjectHealth>>, code: string) => h.signals.find(s => s.code === code)

describe('risk signals (visual-redesign 03)', () => {
  it('hours_budget: none without an hours budget; ok under 80 %; Avís at 80 %; En risc at 100 %; a running session counts (B3)', async () => {
    const { ana, area } = await setup()
    const none = await createProject(ana, { areaId: area.id, name: 'Sense' })
    expect(signal(await getProjectHealth(ana, none.id), 'hours_budget')).toMatchObject({ state: 'not_evaluable', reason: 'no_budget' })

    const p = await createProject(ana, { areaId: area.id, name: 'Web', budgetMinutes: 60 * 60 })
    const t = await createTask(ana, p.id, { title: 'Disseny' })
    await minutesOn(ana.userId, t.id, 47 * 60)
    let h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'hours_budget')).toMatchObject({ state: 'ok', value: '78.3', threshold: '80.0', basis: 'minutes' })
    expect(h.level).toBe('on_track')
    await minutesOn(ana.userId, t.id, 60, true) // 48 h with the running hour
    h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'hours_budget')).toMatchObject({ state: 'active', level: 'at_risk', value: '80.0' })
    expect(h.level).toBe('at_risk')
    await minutesOn(ana.userId, t.id, 12 * 60)
    h = await getProjectHealth(ana, p.id)
    expect(signal(h, 'hours_budget')).toMatchObject({ state: 'active', level: 'off_track', value: '100.0' })
    expect(h.level).toBe('off_track')
  })

  it('the old signals never come out, for anyone (B4)', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', agreedAmount: '100.00', budgetMinutes: 600 })
    const t = await createTask(ana, p.id, { title: 'Disseny', estimateMinutes: 60 })
    await minutesOn(ana.userId, t.id, 300) // no cost rate: a session without a cost
    for (const who of [ana, fin]) {
      const codes = (await getProjectHealth(who, p.id)).signals.map(s => s.code)
      expect(codes).not.toContain('budget_ahead')
      expect(codes).not.toContain('cost_incomplete')
      expect(codes).not.toContain('hour_bank_exhausted')
    }
  })

  it('project_due only counts once past with open work (B5)', async () => {
    const { ana, area } = await setup()
    const d = await today()
    const soon = await createProject(ana, { areaId: area.id, name: 'Aviat', dueDate: addDays(d, 2) })
    await createTask(ana, soon.id, { title: 'Obert', estimateMinutes: 600 })
    expect(signal(await getProjectHealth(ana, soon.id), 'project_due')).toMatchObject({ state: 'ok' })
    const past = await createProject(ana, { areaId: area.id, name: 'Passat', dueDate: addDays(d, -1) })
    await createTask(ana, past.id, { title: 'Obert' })
    expect(signal(await getProjectHealth(ana, past.id), 'project_due')).toMatchObject({ state: 'active', level: 'off_track' })
  })

  it('«Ho sé…» works without a note; a note only reaches finance, the rest see who, until when and that there is one (B6)', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Web', budgetMinutes: 60 })
    const t = await createTask(ana, p.id, { title: 'Disseny' })
    await minutesOn(ana.userId, t.id, 55)
    const until = addDays(await today(), 7)
    let h = await acknowledgeSignal(ana, p.id, { signal: 'hours_budget', until })
    expect(signal(h, 'hours_budget')).toMatchObject({ state: 'acknowledged', acknowledgement: { reason: null, hasNote: false, until, createdByName: 'Ana' } })
    h = await getProjectHealth(fin, p.id)
    expect(h.level).toBe('on_track')

    const q = await createProject(ana, { areaId: area.id, name: 'Altre', budgetMinutes: 60 })
    const t2 = await createTask(ana, q.id, { title: 'Codi' })
    await minutesOn(ana.userId, t2.id, 55)
    await acknowledgeSignal(ana, q.id, { signal: 'hours_budget', reason: 'El client paga 10 h més', until })
    expect(signal(await getProjectHealth(fin, q.id), 'hours_budget')!.acknowledgement).toMatchObject({ reason: 'El client paga 10 h més', hasNote: true })
    expect(signal(await getProjectHealth(ana, q.id), 'hours_budget')!.acknowledgement).toMatchObject({ reason: null, hasNote: true })
  })
})
