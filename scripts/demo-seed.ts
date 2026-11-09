// Fictional demo data for development, screenshots and demos. Never run against a real installation.
// Usage: DATABASE_URL=… bun scripts/demo-seed.ts --admin=you@example.test
import { eq } from 'drizzle-orm'
import { addDays, fromZoned, mondayOf, toZoned } from '../shared/utils/tz'
import { closeDb, getDb } from '../server/database'
import { user } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createBlock } from '../server/services/planning'
import { createProject, saveMilestone } from '../server/services/projects'
import { getSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { createEntry, startTimer } from '../server/services/time'

if (process.env.NODE_ENV === 'production') throw new Error('demo-seed refuses to run with NODE_ENV=production')
const email = process.argv.find(a => a.startsWith('--admin='))?.slice(8)
if (!email) throw new Error('usage: bun scripts/demo-seed.ts --admin=<existing admin email>')

try {
  const [u] = await getDb().select({ id: user.id }).from(user).where(eq(user.email, email))
  if (!u) throw new Error(`no user ${email}`)
  const admin = await loadActor(u.id)
  const { timezone: tz } = await getSettings()
  const monday = mondayOf(toZoned(new Date(), tz).date)
  const at = (dayOffset: number, hh: number, mm = 0) => fromZoned(addDays(monday, dayOffset), hh * 60 + mm, tz)
  const due = (days: number) => addDays(monday, days)

  const studio = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  const clients = await Promise.all([
    saveClient(admin, { name: 'Fusteria Pujol', email: 'hola@fusteriapujol.test' }),
    saveClient(admin, { name: 'Cooperativa Vall Fosca', email: 'info@vallfosca.test' }),
    saveClient(admin, { name: 'Escola Bressol Els Pins', email: 'direccio@elspins.test' }),
  ])
  const web = await createProject(admin, { areaId: studio.id, clientId: clients[0].id, name: 'Web i botiga en línia', agreedAmount: '4800.00', budgetMinutes: 60 * 60, dueDate: due(38), status: 'active' })
  const app = await createProject(admin, { areaId: studio.id, clientId: clients[1].id, name: 'App de reserves', agreedAmount: '9600.00', budgetMinutes: 120 * 60, dueDate: due(66), status: 'active' })
  const course = await createProject(admin, { areaId: studio.id, clientId: clients[2].id, name: 'Pla de formació digital', budgetMinutes: 24 * 60, dueDate: due(17), status: 'active' })
  const ops = await createProject(admin, { areaId: studio.id, name: 'Administració i comercial', status: 'active' })
  await createProject(admin, { areaId: studio.id, name: 'Manual de marca', status: 'on_hold' })
  await createProject(admin, { areaId: studio.id, name: 'Proposta Ajuntament', status: 'draft' })
  const beta = await saveMilestone(admin, web.id, { title: 'Botiga en proves', dueDate: due(18) })

  const T = async (projectId: string, title: string, extra: Parameters<typeof createTask>[2] extends infer X ? Partial<X> : never = {}) =>
    createTask(admin, projectId, { title, assigneeId: admin.userId, ...extra })
  const t = {
    wire: await T(web.id, 'Wireframes de la fitxa de producte', { status: 'done' }),
    design: await T(web.id, 'Disseny visual de la botiga', { status: 'in_progress', dueDate: due(4), milestoneId: beta.id }),
    pay: await T(web.id, 'Integració del pagament', { status: 'ready', dueDate: due(11) }),
    copy: await T(web.id, 'Textos de les categories', { status: 'blocked', dueDate: due(3) }),
    api: await T(app.id, 'API de disponibilitat', { status: 'in_progress', dueDate: due(9) }),
    flow: await T(app.id, 'Flux de reserva en tres passos', { status: 'in_review', dueDate: due(5) }),
    push: await T(app.id, 'Avisos de recordatori', { status: 'pending' }),
    s1: await T(course.id, 'Sessió 1: correu i calendari', { status: 'ready', dueDate: due(2) }),
    s2: await T(course.id, 'Material de la sessió 2', { status: 'pending', dueDate: due(9) }),
    admin: await T(ops.id, 'Facturació i administració', { status: 'in_progress' }),
    sales: await T(ops.id, 'Seguiment comercial', { status: 'pending' }),
  }

  const blocks: [string, number, number, number][] = [
    [t.design.id, 0, 9, 3], [t.copy.id, 0, 14, 1.5], [t.admin.id, 0, 16, 1],
    [t.api.id, 1, 9, 3.5], [t.s1.id, 1, 15, 2],
    [t.design.id, 2, 9, 2.5], [t.flow.id, 2, 12, 1.5], [t.sales.id, 2, 16, 1],
    [t.pay.id, 3, 9, 3], [t.api.id, 3, 14, 2.5],
    [t.flow.id, 4, 9, 2], [t.s2.id, 4, 11.5, 1.5], [t.admin.id, 4, 15, 1.5],
  ]
  for (const [taskId, d, h, len] of blocks) {
    const start = at(d, Math.floor(h), (h % 1) * 60)
    await createBlock(admin, { taskId, startsAt: start, endsAt: new Date(start.getTime() + len * 3600_000) })
  }

  const now = Date.now()
  const sessions: [string, number, number, number][] = [
    [t.wire.id, -5, 9, 3], [t.design.id, -4, 9.5, 4], [t.api.id, -3, 9, 3.5], [t.admin.id, -3, 15, 1],
    [t.design.id, 0, 9, 2.75], [t.copy.id, 0, 14, 1.25], [t.api.id, 1, 9, 3.25], [t.s1.id, 1, 15, 1.75],
    [t.design.id, 2, 9, 2.5], [t.flow.id, 2, 12, 1.5],
  ]
  for (const [taskId, d, h, len] of sessions) {
    const start = at(d, Math.floor(h), Math.round((h % 1) * 60))
    const end = new Date(start.getTime() + len * 3600_000)
    if (end.getTime() < now - 3600_000) await createEntry(admin, { taskId, startedAt: start, endedAt: end })
  }
  await startTimer(admin, t.design.id)
  console.log(`[demo-seed] fictional demo data created for ${email} (week of ${monday})`)
}
finally {
  await closeDb()
}
