// today-cockpit OR-2: preview a block's conflicts and move or drop the rest of a started block.
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { calendarBusy, calendarConnections, plannedBlocks, timeEntries } from '../server/database/schema'
import { createArea, setAreaMember } from '../server/services/areas'
import { createBlock, deleteBlock, listBlocks, moveRemaining, previewBlock, updateBlock } from '../server/services/planning'
import { createProject } from '../server/services/projects'
import { createTask, updateTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const at = (iso: string) => new Date(iso)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const p = await createProject(admin, { areaId: area.id, name: 'Web' })
  const t = await createTask(admin, p.id, { title: 'Fitxa', assigneeId: ana.userId })
  const t2 = await createTask(admin, p.id, { title: 'Textos', assigneeId: ana.userId })
  return { admin, ana, p, t, t2 }
}

async function busy(userId: string, s: string, e: string) {
  const [c] = await getDb().insert(calendarConnections).values({ userId, provider: 'google', secretEnc: 'x', secretKeyId: 'k' }).returning()
  await getDb().insert(calendarBusy).values({ connectionId: c!.id, startsAt: at(s), endsAt: at(e), tentative: false })
}

describe('preview a block (today-cockpit OR-2)', () => {
  it('names visible overlapping blocks and busy time, clipped; ignores the block being moved; saves nothing', async () => {
    const { ana, t, t2 } = await setup()
    const a = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-02T14:00:00Z'), endsAt: at('2026-11-02T16:00:00Z') })
    const b = await createBlock(ana, { taskId: t2.id, startsAt: at('2026-11-02T15:30:00Z'), endsAt: at('2026-11-02T16:30:00Z') })
    await busy(ana.userId, '2026-11-02T15:00:00Z', '2026-11-02T15:45:00Z')
    const r = await previewBlock(ana, { taskId: t2.id, startsAt: at('2026-11-02T15:15:00Z'), endsAt: at('2026-11-02T16:15:00Z'), ignoreId: b.id })
    expect(r.overlaps).toEqual([{ blockId: a.id, startsAt: at('2026-11-02T15:15:00Z'), endsAt: at('2026-11-02T16:00:00Z') }])
    expect(r.busy).toEqual([{ startsAt: at('2026-11-02T15:15:00Z'), endsAt: at('2026-11-02T15:45:00Z') }])
    expect(r.hasOverlap).toBe(true)
    expect(await getDb().select().from(plannedBlocks)).toHaveLength(2)
    await expectFail(previewBlock(ana, { startsAt: at('2026-11-02T16:00:00Z'), endsAt: at('2026-11-02T15:00:00Z') }), 400, 'invalid_interval')
  })

  it('another person\'s hidden block counts without being named; clients are refused', async () => {
    const { admin, ana, t } = await setup()
    const solo = await createArea(admin, { name: 'Privat', visibility: 'members' })
    const hidden = await createProject(admin, { areaId: solo.id, name: 'Secret' })
    const ht = await createTask(admin, hidden.id, { title: 'Secret', assigneeId: admin.userId })
    await createBlock(admin, { taskId: ht.id, startsAt: at('2026-11-02T09:00:00Z'), endsAt: at('2026-11-02T10:00:00Z') })
    const r = await previewBlock(ana, { userId: admin.userId, taskId: t.id, startsAt: at('2026-11-02T09:30:00Z'), endsAt: at('2026-11-02T10:30:00Z') })
    expect(r.overlaps).toEqual([])
    expect(r.hasOverlap).toBe(true)
  })
})

describe('the rest of a started block (today-cockpit OR-2)', () => {
  it('moves exactly what is left; what passed stays; time entries never change', async () => {
    const { ana, t } = await setup()
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:05:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-02T09:00:00Z'), endsAt: at('2026-11-02T11:00:00Z') })
    const now = at('2026-11-02T10:20:30Z')
    const r = await moveRemaining(ana, b.id, { version: b.version, startsAt: at('2026-11-02T14:00:00Z'), endsAt: at('2026-11-02T14:40:00Z') }, 'k1', now)
    expect(r.cut.endsAt).toEqual(at('2026-11-02T10:20:00Z'))
    expect(r.moved!.startsAt).toEqual(at('2026-11-02T14:00:00Z'))
    expect(r.moved!.endsAt).toEqual(at('2026-11-02T14:40:00Z'))
    // Same key: same result, no second block.
    const again = await moveRemaining(ana, b.id, { version: b.version, startsAt: at('2026-11-02T14:00:00Z'), endsAt: at('2026-11-02T14:40:00Z') }, 'k1', now)
    expect(again.moved!.id).toBe(r.moved!.id)
    expect(await listBlocks(ana, { from: at('2026-11-02T00:00:00Z'), to: at('2026-11-03T00:00:00Z') })).toHaveLength(2)
    expect((await getDb().select().from(timeEntries)).map(e => e.endedAt?.toISOString())).toEqual(['2026-11-02T10:00:00.000Z'])
    // An old version is stale.
    await expectFail(moveRemaining(ana, b.id, { version: b.version, drop: true }, undefined, at('2026-11-02T10:21:00Z')), 409, 'stale')
  })

  it('drop keeps only what passed; not started, ended or done blocks are refused', async () => {
    const { ana, t, t2 } = await setup()
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-02T09:00:00Z'), endsAt: at('2026-11-02T11:00:00Z') })
    const r = await moveRemaining(ana, b.id, { version: b.version, drop: true }, undefined, at('2026-11-02T09:30:00Z'))
    expect(r.moved).toBeNull()
    expect(r.cut.endsAt).toEqual(at('2026-11-02T09:30:00Z'))
    await expectFail(moveRemaining(ana, b.id, { version: r.cut.version, drop: true }, undefined, at('2026-11-02T08:00:00Z')), 409, 'block_not_started')
    await expectFail(moveRemaining(ana, b.id, { version: r.cut.version, drop: true }, undefined, at('2026-11-02T12:00:00Z')), 409, 'block_not_started')
    const d = await createBlock(ana, { taskId: t2.id, startsAt: at('2026-11-02T09:00:00Z'), endsAt: at('2026-11-02T11:00:00Z') })
    const task = await updateTask(ana, t2.id, t2.version, { status: 'done' })
    expect(task.status).toBe('done')
    await expectFail(moveRemaining(ana, d.id, { version: d.version, drop: true }, undefined, at('2026-11-02T10:00:00Z')), 409, 'task_done')
    await expectFail(moveRemaining(ana, d.id, { version: d.version }, undefined, at('2026-11-02T10:00:00Z')), 400, 'invalid_interval')
  })
})

describe('delete a block only at a version (today-cockpit undo)', () => {
  it('someone else\'s edit since is never lost: 409 stale and the block stays; the right version deletes it', async () => {
    const { ana, admin, t } = await setup()
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-02T14:00:00Z'), endsAt: at('2026-11-02T15:00:00Z') })
    await updateBlock(admin, b.id, b.version, { endsAt: at('2026-11-02T15:30:00Z') })
    await expectFail(deleteBlock(ana, b.id, b.version), 409, 'stale')
    expect((await getDb().select().from(plannedBlocks)).map(x => x.id)).toEqual([b.id])
    await deleteBlock(ana, b.id, b.version + 1)
    expect(await getDb().select().from(plannedBlocks)).toEqual([])
  })
})
