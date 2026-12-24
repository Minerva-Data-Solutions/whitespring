// What a client user finds when they come in (client-portal OR-4): their projects and what waits for them, and one
// project's home. Explicit projections only (B36): what is not published is simply not there.
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { viewableAs } from '../../../shared/utils/viewable'
import { getDb, type DbOrTx } from '../../database'
import { clientAsks, milestones, projectLinks, projects } from '../../database/schema'
import type { Actor } from '../access/actor'
import { notFound } from '../errors'
import { getSettings } from '../settings'
import { grantOf, isClosed, portalVisible } from './access'
import { clientAskViews } from './asks'
import { findContact } from './contact'
import { portalReaders } from './readers'
import { turnsOf } from './turns'
import { versionFiles } from './versions'

const projectProjection = {
  id: projects.id, name: projects.name, objective: projects.publishedObjective, status: projects.publishedStatus, publishedAt: projects.publishedAt,
  closed: isClosed,
}

export async function portalProjects(actor: Actor) {
  const a = await grantOf(actor)
  return getDb().select(projectProjection).from(projects).where(portalVisible(a)).orderBy(asc(projects.name))
}

/** The shared milestones of each project, in the order of the path; «now» is the first one not done. */
async function paths(db: DbOrTx, projectIds: string[]) {
  const rows = projectIds.length
    ? await db.select({ projectId: milestones.projectId, id: milestones.id, title: milestones.title, dueDate: milestones.dueDate, done: sql<boolean>`${milestones.status} = 'done'` })
      .from(milestones).where(and(inArray(milestones.projectId, projectIds), eq(milestones.sharedWithClient, true)))
      .orderBy(asc(milestones.position), asc(milestones.dueDate))
    : []
  return (projectId: string) => {
    const path = rows.filter(m => m.projectId === projectId).map(({ projectId: _, ...m }) => m)
    return { milestones: path, currentMilestoneId: path.find(m => !m.done)?.id ?? null }
  }
}

/** «Et toca a tu» over every project shared with me, and the projects themselves. */
export async function portalHome(actor: Actor) {
  const a = await grantOf(actor)
  const db = getDb()
  const mine = await db.select({ id: projects.id, name: projects.name, objective: projects.publishedObjective, closed: isClosed })
    .from(projects).where(portalVisible(a)).orderBy(asc(projects.name))
  const { waiting, preparing } = await turnsOf(db, mine.map(p => p.id))
  const askIds = waiting.flatMap(w => w.type === 'ask' ? [w.id] : [])
  const asks = askIds.length ? await db.select().from(clientAsks).where(inArray(clientAsks.id, askIds)) : []
  const views = new Map((await clientAskViews(db, actor.userId, asks, false)).map(v => [v.id, v]))
  const attached = await versionFiles(db, waiting.flatMap(w => w.type === 'version' ? [w.id] : []))
  const path = await paths(db, mine.map(p => p.id))
  return {
    waiting: waiting.map((w) => {
      if (w.type === 'ask') return { type: w.type, projectId: w.projectId, ask: views.get(w.id)! }
      const { id: versionId, type, ...version } = w
      const file = attached.get(versionId)
      return { type, versionId, ...version, view: file ? viewableAs(file) : null }
    }),
    projects: mine.map(p => ({ ...p, ...path(p.id), preparing: preparing.filter(x => x.projectId === p.id).map(({ projectId: _, ...x }) => x) })),
  }
}

/** One project's home. The contact's address only on a finished project, with the support address behind it (B37). */
export async function portalProject(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [found] = await db.select({ ...projectProjection, contactId: projects.publishedContactId }).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!found) notFound()
  const { contactId, ...p } = found!
  const contact = await findContact(db, projectId, contactId)
  const links = await db.select({ id: projectLinks.id, title: projectLinks.title, url: projectLinks.url }).from(projectLinks)
    .where(and(eq(projectLinks.projectId, projectId), eq(projectLinks.status, 'published'))).orderBy(asc(projectLinks.position), asc(projectLinks.createdAt))
  return {
    ...p, ...(await paths(db, [projectId]))(projectId), links,
    contact: contact ? { name: contact.name } : null,
    contactEmail: p.closed ? contact?.email ?? (await getSettings(db)).supportEmail : null,
    // Who else of my account sees what I write and send here, by name only.
    alsoSeenBy: (await portalReaders(db, projectId)).filter(r => r.id !== actor.userId).map(r => r.name),
  }
}
