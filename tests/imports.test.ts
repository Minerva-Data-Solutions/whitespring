// us-diari OR-6: bounded CSV importer — preview, all or nothing, idempotent by key, same visibility rules.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, clientAccounts, projects, tasks } from '../server/database/schema'
import { createArea, listAreas } from '../server/services/areas'
import { importCsv, importTemplate, parseCsv } from '../server/services/imports'
import { listNotifications } from '../server/services/notifications'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const csv = (lines: string[]) => `${lines.join('\n')}\n`
const HEAD = 'type,key,name,client_key,project_key,area,status,due_date,contract_type,billing_increment,budget_hours,assignee_email'

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  await createArea(admin, { name: 'Equip', visibility: 'all_internal' })
  return { admin, ana }
}
const count = async () => ({
  clients: (await getDb().select().from(clientAccounts)).length, projects: (await getDb().select().from(projects)).length, tasks: (await getDb().select().from(tasks)).length,
})

describe('CSV import (us-diari 03)', () => {
  it('parses quotes, semicolons, BOM and CRLF', () => {
    expect(parseCsv('﻿a;b\r\n"x;1";"di ""hola"""\r\n\r\n')).toEqual([['a', 'b'], ['x;1', 'di "hola"']])
    expect(parseCsv(importTemplate())[0]).toContain('billing_increment')
  })

  it('preview writes nothing; import is all at once; re-import skips every key', async () => {
    const { admin, ana } = await setup()
    const file = csv([
      HEAD,
      'client,c1,Acme,,,,,,,,,',
      'project,p1,Web,c1,,Equip,active,2026-12-31,,,40,',
      'project,p2,Suport,c1,,equip,,,hourly,15,,',
      `task,t1,"Portada, v2",,p1,,ready,2026-12-01,,,,${(await getDb().query.user.findFirst({ where: (u, { eq }) => eq(u.id, ana.userId) }))!.email}`,
    ])
    const preview = await importCsv(admin, { csv: file, preview: true })
    expect(preview).toMatchObject({ preview: true, rows: 4, created: { clients: 1, projects: 2, tasks: 1 }, errors: [] })
    expect(await count()).toEqual({ clients: 0, projects: 0, tasks: 0 })

    const done = await importCsv(admin, { csv: file })
    expect(done).toMatchObject({ preview: false, created: { clients: 1, projects: 2, tasks: 1 }, skipped: { clients: 0, projects: 0, tasks: 0 } })
    const [p2] = await getDb().select().from(projects).where(eq(projects.name, 'Suport'))
    expect(p2).toMatchObject({ contractType: 'hourly', billingIncrementMinutes: 15 })
    const [t1] = await getDb().select().from(tasks)
    expect(t1).toMatchObject({ title: 'Portada, v2', status: 'ready', assigneeId: ana.userId, dueDate: '2026-12-01' })
    expect((await listNotifications(ana, {})).map(n => n.kind)).toEqual(['task_assigned'])

    const again = await importCsv(admin, { csv: file })
    expect(again).toMatchObject({ created: { clients: 0, projects: 0, tasks: 0 }, skipped: { clients: 1, projects: 2, tasks: 1 } })
    expect(await count()).toEqual({ clients: 1, projects: 2, tasks: 1 })
    // A later file can hang new tasks from an already imported project.
    await importCsv(admin, { csv: csv([HEAD, 'task,t2,Peu,,p1,,,,,,,']) })
    expect((await count()).tasks).toBe(2)
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'import.csv'))).length).toBe(3)
  })

  it('any error → nothing is imported, with the row and column of every problem', async () => {
    const { admin } = await setup()
    const file = csv([
      HEAD,
      'client,c1,Acme,,,,,,,,,',
      'project,p1,Web,c9,,Equip,,31/12/2026,,,,',
      'project,p2,Web 2,,,Nowhere,,,,7,,',
      'task,t1,,,p404,,,,,,,nobody@example.test',
      'task,t1,Dup,,p1,,,,,,,',
      'invoice,i1,Nope,,,,,,,,,',
    ])
    const r = await importCsv(admin, { csv: file, preview: true })
    expect(r.errors).toEqual([
      { row: 3, column: 'due_date', code: 'invalid_date' },
      { row: 3, column: 'client_key', code: 'unknown_reference' },
      { row: 4, column: 'billing_increment', code: 'invalid_value' },
      { row: 4, column: 'area', code: 'invalid_area' },
      { row: 5, column: 'name', code: 'required' },
      { row: 5, column: 'project_key', code: 'unknown_reference' },
      { row: 5, column: 'assignee_email', code: 'invalid_user' },
      { row: 6, column: 'key', code: 'duplicate_key' },
      { row: 7, column: 'type', code: 'invalid_type' },
    ])
    await expectFail(importCsv(admin, { csv: file }), 400, 'import_invalid')
    expect(await count()).toEqual({ clients: 0, projects: 0, tasks: 0 })
    await expectFail(importCsv(admin, { csv: 'nom,clau\nx,y\n' }), 400, 'csv_header')
  })

  it('same visibility rules: no private areas of others, no tasks in projects the importer cannot see', async () => {
    const { admin, ana } = await setup()
    await createArea(admin, { name: 'Direcció', visibility: 'members' })
    expect((await importCsv(ana, { csv: csv([HEAD, 'project,p1,Secret,,,Direcció,,,,,,']), preview: true })).errors).toEqual([{ row: 2, column: 'area', code: 'invalid_area' }])
    // Admin imports a project into their personal area; Ana cannot hang tasks from it.
    expect((await listAreas(admin)).some(a => a.kind === 'personal')).toBe(true)
    await importCsv(admin, { csv: csv([HEAD, 'project,pp,Diari,,,personal,,,,,,']) })
    expect((await importCsv(ana, { csv: csv([HEAD, 'task,t1,Spy,,pp,,,,,,,']), preview: true })).errors).toEqual([{ row: 2, column: 'project_key', code: 'unknown_reference' }])
    await expectFail(importCsv({ ...ana, role: 'client' }, { csv: csv([HEAD]) }), 403, 'forbidden')
  })
})
