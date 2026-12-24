// What a client user finds when they come in (client-portal OR-4): their projects and what waits for them, and one
// project's home. Explicit projections only (B36): what is not published is simply not there. The team's preview reads
// the same ones (B24); only it may ask for the `draft` view.
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm'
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
import { onPath, type View } from './view'

/** «Com va», its date and the contact, as published or as prepared. */
const told = (view: View) => view === 'live'
  ? { objective: projects.publishedObjective, status: projects.publishedStatus, publishedAt: projects.publishedAt, contactId: projects.publishedContactId }
  : {
      objective: projects.clientObjective, status: projects.clientStatus, contactId: projects.clientContactId,
      publishedAt: sql`case when ${projects.clientObjective} is distinct from ${projects.publishedObjective} then now() else ${projects.publishedAt} end`.mapWith(projects.publishedAt),
    }

const projectProjection = (view: View) => {
  const { contactId: _, ...shown } = told(view)
  return { id: projects.id, name: projects.name, ...shown, closed: isClosed }
}

export async function portalProjects(actor: Actor) {
  const a = await grantOf(actor)
  return getDb().select(projectProjection('live')).from(projects).where(portalVisible(a)).orderBy(asc(projects.name))
}

/** The shared milestones of each project, in the order of the path; «now» is the first one not done. */
async function paths(db: DbOrTx, projectIds: string[], view: View) {
  const rows = projectIds.length
    ? await db.select({ projectId: milestones.projectId, id: milestones.id, title: milestones.title, dueDate: milestones.dueDate, done: sql<boolean>`${milestones.status} = 'done'` })
      .from(milestones).where(and(inArray(milestones.projectId, projectIds), onPath(view)))
      .orderBy(asc(milestones.position), asc(milestones.dueDate))
    : []
  return (projectId: string) => {
    const path = rows.filter(m => m.projectId === projectId).map(({ projectId: _, ...m }) => m)
    return { milestones: path, currentMilestoneId: path.find(m => !m.done)?.id ?? null }
  }
}

/** «Et toca a tu» over some projects, and the projects themselves, as one person of the client reads them. */
export async function homeOf(db: DbOrTx, userId: string, scope: SQL, view: View) {
  const mine = await db.select({ id: projects.id, name: projects.name, objective: told(view).objective, closed: isClosed })
    .from(projects).where(scope).orderBy(asc(projects.name))
  const { waiting, preparing } = await turnsOf(db, mine.map(p => p.id), view)
  const askIds = waiting.flatMap(w => w.type === 'ask' ? [w.id] : [])
  const asks = askIds.length ? await db.select().from(clientAsks).where(inArray(clientAsks.id, askIds)) : []
  const views = new Map((await clientAskViews(db, userId, asks, false)).map(v => [v.id, v]))
  const attached = await versionFiles(db, waiting.flatMap(w => w.type === 'version' ? [w.id] : []))
  const path = await paths(db, mine.map(p => p.id), view)
  return {
    waiting: waiting.map((w) => {
      if (w.type === 'ask') return { type: w.type, projectId: w.projectId, ask: views.get(w.id)! }
      const { type, id: versionId, projectId, deliverableId, title, number, dueDate, publishedAt, url } = w
      const file = attached.get(versionId)
      return { type, versionId, projectId, deliverableId, title, number, dueDate, publishedAt, url, view: file ? viewableAs(file) : null }
    }),
    projects: mine.map(p => ({
      ...p, ...path(p.id),
      preparing: preparing.filter(x => x.projectId === p.id).map(({ deliverableId, title, number }) => ({ deliverableId, title, number })),
    })),
  }
}

export async function portalHome(actor: Actor) {
  const a = await grantOf(actor)
  return homeOf(getDb(), actor.userId, portalVisible(a), 'live')
}

/** One project's home, of a project already found. The contact's address only on a finished one, with the support address behind it (B37). */
export async function projectHome(db: DbOrTx, scope: SQL, userId: string, view: View) {
  const [found] = await db.select({ ...projectProjection(view), contactId: told(view).contactId }).from(projects).where(scope)
  if (!found) notFound()
  const { contactId, ...p } = found!
  const contact = await findContact(db, p.id, contactId)
  // In draft a prepared link stands in for the published one it will replace.
  const shown = view === 'live'
    ? eq(projectLinks.status, 'published')
    : sql`(${projectLinks.status} = 'draft' or (${projectLinks.status} = 'published' and not exists (
        select 1 from project_links next where next.replaces_id = "project_links"."id" and next.status = 'draft')))`
  const links = await db.select({ id: projectLinks.id, title: projectLinks.title, url: projectLinks.url }).from(projectLinks)
    .where(and(eq(projectLinks.projectId, p.id), shown)).orderBy(asc(projectLinks.position), asc(projectLinks.createdAt))
  return {
    ...p, ...(await paths(db, [p.id], view))(p.id), links,
    contact: contact ? { name: contact.name } : null,
    contactEmail: p.closed ? contact?.email ?? (await getSettings(db)).supportEmail : null,
    // Who else of my account sees what I write and send here, by name only.
    alsoSeenBy: (await portalReaders(db, p.id)).filter(r => r.id !== userId).map(r => r.name),
  }
}

export async function portalProject(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  return projectHome(getDb(), and(eq(projects.id, projectId), portalVisible(a))!, actor.userId, 'live')
}
