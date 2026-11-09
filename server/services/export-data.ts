// Portable JSON export (v0.3.0, OR-9, P21). Built only from the same scoped services the views use, so it never holds
// more than the actor can see. Plain JSON, documented inline, readable without Whitespring. Files are referenced by
// metadata, SHA-256 and their path inside the files volume (`app_files`); the bytes travel with the volume backup.
import { and, eq, inArray } from 'drizzle-orm'
import { getDb } from '../database'
import { files } from '../database/schema'
import type { Actor } from './access/actor'
import { listAreas } from './areas'
import { listBudgetRevisions } from './budgets'
import { getClient, listClients } from './clients'
import { listComments } from './comments'
import { listDeliverables } from './deliverables'
import { fail } from './errors'
import { listBlocks } from './planning'
import { getProject, listProjects } from './projects'
import { listDirectCosts, listRates } from './rates'
import { getSettings } from './settings'
import { listTasks } from './tasks'
import { listEntries } from './time'
import { listUpdates } from './updates'
import { listUsers } from './users'

const ABOUT = [
  'Whitespring portable export. Everything the exporting person could see at exportedAt, nothing more.',
  'Instants are ISO 8601 in UTC; civil dates are YYYY-MM-DD; durations are seconds (time entries) or minutes (budgets, estimates).',
  'Money is a decimal string in the currency of its project; amounts, rates and costs only appear for people with the finance permission.',
  'files[].storagePath is relative to the files volume (FILES_DIR, Compose volume app_files); check bytes with files[].sha256.',
  'Ids are stable UUIDs (people: text ids) and link the collections together (projectId, taskId, deliverableId, versionId).',
].join(' ')

const ALL_TIME = { from: new Date('1970-01-01T00:00:00Z'), to: new Date('2200-01-01T00:00:00Z') }

export async function dataExport(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const finance = actor.canViewFinance
  const [settings, people, areas, clientRows, projectRows, tasks] = await Promise.all([
    getSettings(), listUsers(actor, { kind: 'all' }), listAreas(actor), listClients(actor), listProjects(actor), listTasks(actor, { limit: 'all' }),
  ])
  const projectIds = projectRows.map(p => p.id)

  const [clients, projects, timeEntries, plannedBlocks] = await Promise.all([
    Promise.all(clientRows.map(c => getClient(actor, c.id))),
    Promise.all(projectIds.map(id => getProject(actor, id))),
    Promise.all(people.map(u => listEntries(actor, { userId: u.id, limit: 'all' }))).then(r => r.flat()),
    Promise.all(people.map(u => listBlocks(actor, { ...ALL_TIME, userId: u.id }))).then(r => r.flat()),
  ])
  const perProject = await Promise.all(projectIds.map(async id => ({
    id,
    budgetRevisions: await listBudgetRevisions(actor, id),
    updates: await listUpdates(actor, id),
    deliverables: await listDeliverables(actor, id),
    directCosts: finance ? await listDirectCosts(actor, id) : undefined,
  })))
  const deliverables = perProject.flatMap(p => p.deliverables.map(d => ({ ...d, projectId: p.id })))
  const comments = (await Promise.all(deliverables.map(async d => (await listComments(actor, d.id)).map(c => ({ ...c, deliverableId: d.id }))))).flat()

  const versionIds = deliverables.flatMap(d => d.versions.map(v => v.id))
  const fileRows = versionIds.length
    ? await getDb().select().from(files).where(and(eq(files.ownerType, 'deliverable_version'), inArray(files.ownerId, versionIds)))
    : []

  return {
    format: 'whitespring-export' as const,
    formatVersion: 1,
    about: ABOUT,
    exportedAt: new Date().toISOString(),
    exportedBy: { id: actor.userId, name: people.find(p => p.id === actor.userId)?.name ?? null },
    installation: { companyName: settings.companyName, timezone: settings.timezone, currency: settings.currency },
    people,
    areas,
    clients,
    projects: projects.map(({ budget: _b, ...p }) => p),
    budgetRevisions: perProject.flatMap(p => p.budgetRevisions.map(r => ({ ...r, projectId: p.id }))),
    tasks,
    timeEntries,
    plannedBlocks,
    updates: perProject.flatMap(p => p.updates.map(u => ({ ...u, projectId: p.id }))),
    deliverables,
    comments,
    files: fileRows.map(f => ({ id: f.id, versionId: f.ownerId, name: f.originalName, type: f.mimeType, size: f.sizeBytes, sha256: f.sha256, storagePath: `${f.storageKey.slice(0, 2)}/${f.storageKey}` })),
    ...(finance
      ? { costRates: await listRates(actor), directCosts: perProject.flatMap(p => (p.directCosts ?? []).map(c => ({ ...c, projectId: p.id }))) }
      : {}),
  }
}
