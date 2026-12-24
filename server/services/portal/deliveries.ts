// What reaches nobody waits (client-portal B18): publications and team replies made while the portal is paused, not
// open or without anyone who can enter. Whoever can enter later is told once, in one notice and one mail each.
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm'
import ca from '../../../i18n/locales/ca.json'
import type { Tx } from '../../database'
import { clientRequests, commentDeliveries, comments, deliverables, portalPublicationItems, portalPublications, projects } from '../../database/schema'
import { fill } from '../mail'
import { notifyPortalPublication } from '../notifications'
import { sharedFile } from './access'
import { outwardTitle } from './conversations'
import { KINDS, mailTitleOf } from './items'
import { portalRecipients } from './readers'

/**
 * No project (the client does not see where it was written) or a paused portal: saved, not delivered. Returns who it
 * was delivered to.
 */
export async function recordDelivery(tx: Tx, commentId: string, projectId: string | undefined) {
  // Takes turns with a reopening, so a reply cannot fall between it and its delivery.
  if (projectId) await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for('share')
  const readerIds = projectId ? (await portalRecipients(tx, projectId)).map(r => r.id) : []
  await tx.insert(commentDeliveries).values({ commentId, readerIds, deliveredAt: readerIds.length ? new Date() : null })
  return readerIds
}

/** The titles of what these publications put there and the client can still see, oldest first. */
async function stillShown(tx: Tx, project: typeof projects.$inferSelect, publications: { id: string, publishedAt: Date }[]) {
  if (!publications.length) return []
  const at = new Map(publications.map(p => [p.id, +p.publishedAt]))
  const rows = await tx.select().from(portalPublicationItems).where(inArray(portalPublicationItems.publicationId, [...at.keys()]))
  rows.sort((a, b) => at.get(a.publicationId)! - at.get(b.publicationId)! || (a.snapshot.position ?? 0) - (b.snapshot.position ?? 0))
  const shown = new Set<typeof rows[number]>()
  for (const kind of new Set(rows.map(r => r.kind))) {
    const newestFirst = rows.filter(r => r.kind === kind).reverse()
    const states = await KINDS[kind].states(tx, project, newestFirst)
    newestFirst.forEach((row, i) => states[i] === 'published' && shown.add(row))
  }
  return rows.filter(r => shown.has(r)).flatMap(r => mailTitleOf(r.kind, r.snapshot) ?? [])
}

/** The team's replies that reached nobody, in threads of this project the client can open. */
const heldReplies = (tx: Tx, projectId: string) => tx.select({
  commentId: commentDeliveries.commentId, threadId: comments.resourceId,
  request: { kind: clientRequests.kind, title: clientRequests.title, body: clientRequests.body }, fileTitle: deliverables.title,
}).from(commentDeliveries).innerJoin(comments, eq(comments.id, commentDeliveries.commentId))
  .leftJoin(clientRequests, and(eq(comments.resourceType, 'client_request'), eq(clientRequests.id, comments.resourceId)))
  .leftJoin(deliverables, and(eq(comments.resourceType, 'deliverable'), eq(deliverables.id, comments.resourceId), sharedFile()))
  .where(and(isNull(commentDeliveries.deliveredAt), or(eq(clientRequests.projectId, projectId), eq(deliverables.projectId, projectId))))
  .orderBy(asc(comments.createdAt), asc(comments.id))

/** Tells everyone who can enter now about everything of this project that reached nobody. Safe to call again. */
export async function deliverHeld(tx: Tx, projectId: string) {
  // The project's turn: publishing, reopening and access changes wait here, so nothing is told twice.
  const [project] = await tx.select().from(projects).where(eq(projects.id, projectId)).for('no key update')
  const readers = project ? await portalRecipients(tx, projectId) : []
  if (!readers.length) return
  const now = new Date()
  const publications = await tx.update(portalPublications).set({ notifiedAt: now })
    .where(and(eq(portalPublications.projectId, projectId), isNull(portalPublications.notifiedAt)))
    .returning({ id: portalPublications.id, publishedAt: portalPublications.publishedAt })
  const replies = await heldReplies(tx, projectId)
  if (replies.length) {
    await tx.update(commentDeliveries).set({ readerIds: readers.map(r => r.id), deliveredAt: now })
      .where(inArray(commentDeliveries.commentId, replies.map(r => r.commentId)))
  }
  const answered = [...new Map(replies.map(r => [r.threadId, r.request ? outwardTitle(r.request) : r.fileTitle!])).values()]
  const titles = [...await stillShown(tx, project!, publications), ...answered.map(title => fill(ca.mail.itemReply, { title }))]
  if (!titles.length) return
  const [latest] = publications.sort((a, b) => +b.publishedAt - +a.publishedAt)
  const about = latest ? { publicationId: latest.id, key: `pub:${latest.id}` } : { publicationId: null, key: `held:${replies.at(-1)!.commentId}` }
  await notifyPortalPublication(tx, project!, about, readers, titles)
}

/**
 * Runs a change of who can see a client's projects, holding those projects in one order, and then tells whoever can
 * now enter about what had reached nobody. `projectIds` null = every project of the client.
 */
export async function withDelivery(tx: Tx, clientId: string, projectIds: string[] | null, change: () => Promise<void>) {
  const reached = await tx.select({ id: projects.id }).from(projects)
    .where(and(eq(projects.clientId, clientId), projectIds ? inArray(projects.id, projectIds) : undefined))
    .orderBy(asc(projects.id)).for('no key update')
  await change()
  for (const { id } of reached) await deliverHeld(tx, id)
}
