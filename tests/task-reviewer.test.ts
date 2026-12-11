// visual-redesign OR-5: a task's optional reviewer — an internal person or agent — set on creation or later, cleared
// with null; anyone else is refused like an assignee (400 invalid_user).
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { user } from '../server/database/schema'
import { createArea } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { createTask, getTask, updateTask } from '../server/services/tasks'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

describe('task reviewer (visual-redesign OR-5)', () => {
  it('sets, changes and clears the reviewer; a client is not one', async () => {
    const admin = await makeUser('admin', 'Admin')
    const marc = await makeUser('member', 'Marc')
    const laia = await makeUser('member', 'Laia')
    const clientId = randomUUID()
    await getDb().insert(user).values({ id: clientId, name: 'Client', email: `${clientId}@example.test`, role: 'client' })
    const area = await createArea(admin, { name: 'Studio', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const t = await createTask(admin, p.id, { title: 'Fitxa', assigneeId: marc.userId, reviewerId: laia.userId })
    expect(t.reviewerId).toBe(laia.userId)
    const changed = await updateTask(admin, t.id, t.version, { reviewerId: marc.userId })
    expect(changed.reviewerId).toBe(marc.userId)
    const cleared = await updateTask(admin, t.id, changed.version, { reviewerId: null })
    expect(cleared.reviewerId).toBeNull()
    expect((await getTask(admin, t.id)).reviewerId).toBeNull()
    await expectFail(updateTask(admin, t.id, cleared.version, { reviewerId: clientId }), 400, 'invalid_user')
    await expectFail(createTask(admin, p.id, { title: 'B', reviewerId: 'nobody' }), 400, 'invalid_user')
  })
})
