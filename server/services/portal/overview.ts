// The team's view of a project's portal (v0.48.0, client-portal): its state, who sees it and what is prepared.
import { eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { user, workAreas } from '../../database/schema'
import { requireInternal, type Actor } from '../access/actor'
import { smtpConfig } from '../mail'
import { requireVisibleProject } from '../projects'
import { contactChoices, findContact } from './contact'
import { doneOf } from './done'
import { listDrafts } from './publications'
import { pendingInvitations, portalReaders, portalState } from './readers'
import { threadsOf } from './threads'
import { teamTurnsOf, turnsOf } from './turns'

export async function getProjectPortal(actor: Actor, projectId: string) {
  requireInternal(actor)
  const db = getDb()
  const p = await requireVisibleProject(actor, projectId)
  const [area] = await db.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, p.areaId))
  // Names are enough for the team; addresses only for whoever may publish (B19).
  const address = (email: string | null) => actor.canPublish ? email : null
  // A chosen person who can no longer be the contact is still named to the team, marked as not valid.
  const chosen = async (userId: string | null) => {
    if (!userId) return null
    const [who] = await db.select({ name: user.name }).from(user).where(eq(user.id, userId))
    return { id: userId, name: who!.name, valid: !!await findContact(db, projectId, userId) }
  }
  const readers = await portalReaders(db, projectId)
  const theirs = (await turnsOf(db, [projectId])).waiting
  const ours = await teamTurnsOf(db, [projectId])
  const busy = new Set([...ours, ...theirs].map(x => 'deliverableId' in x ? x.deliverableId : x.id))
  return {
    eligible: !!p.clientId && area!.kind === 'business',
    state: portalState(p),
    version: p.version,
    readers: readers.map(r => ({ name: r.name, email: address(r.email) })),
    pending: (await pendingInvitations(db, projectId)).map(i => ({ email: address(i.email) })),
    mailConfigured: !!smtpConfig(),
    info: { objective: p.clientObjective, status: p.clientStatus, publishedObjective: p.publishedObjective },
    contact: { draft: await chosen(p.clientContactId), published: await chosen(p.publishedContactId) },
    contactChoices: await contactChoices(db, projectId),
    drafts: await listDrafts(db, actor, p),
    ours: ours.map((t) => {
      if (t.kind !== 'reply' && t.kind !== 'undelivered') return t
      const { authorId, ...turn } = t
      // Who wrote and can no longer come in is named: the answer will not reach them (J2).
      return { ...turn, gone: t.kind === 'reply' && !readers.some(r => r.id === authorId) ? t.by : null }
    }),
    waiting: theirs.map(w => ({
      kind: w.type === 'ask' ? 'ask' as const : 'approval' as const, id: w.id, title: w.title,
      deliverableId: w.type === 'version' ? w.deliverableId : null, number: w.type === 'version' ? w.number : null,
      dueDate: w.dueDate, lastRemindedAt: w.lastRemindedAt, revision: w.revision,
    })),
    done: await doneOf(db, projectId, await threadsOf(db, [projectId]), busy),
  }
}
