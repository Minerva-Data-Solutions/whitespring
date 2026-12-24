// What a proposed publication publishes is what was looked at (v0.48.0): each step that publishes a draft remembers its
// revision, counting what earlier steps of the same proposal change, so a draft edited since then fails as stale.
import { eq } from 'drizzle-orm'
import type { DbOrTx } from '../database'
import { clientAsks, deliverableVersions, deliverables, milestones, projectLinks, projectUpdates, projects, type PortalKind, type ProposalOperation } from '../database/schema'
import { fail } from './errors'

/** What a revision counts: a draft of each portal kind (`info` also covers the contact), or the whole project. */
type Counter = Exclude<PortalKind, 'contact'> | 'project'

interface Published { counter: Counter, id: string, given?: number, record?: (revision: number) => void }

type Body = { version?: number, revision?: number, shared?: boolean, title?: string, clientObjective?: unknown, clientStatus?: unknown, contactId?: unknown, items?: { kind: PortalKind, id: string, revision: number }[] }

/** The drafts a step publishes, with the revision the proposer gave and where a missing one goes. */
function publishedBy(op: ProposalOperation): Published[] {
  const body = (op.body ?? {}) as Body
  const id = String(op.params?.id)
  switch (op.operation) {
    case 'publishVersion': return [{ counter: 'version', id, given: op.query?.revision === undefined ? undefined : Number(op.query.revision), record: (revision) => { op.query = { ...op.query, revision } } }]
    case 'publishUpdate': return [{ counter: 'update', id, given: body.version, record: (version) => { op.body = { ...body, version } } }]
    case 'publishProjectInfo': return [{ counter: 'project', id, given: body.version, record: (version) => { op.body = { ...body, version } } }]
    case 'setMilestoneSharing': return body.shared ? [{ counter: 'milestone', id: String(op.params?.mid), given: body.revision, record: (revision) => { op.body = { ...body, revision } } }] : []
    case 'publishPortal': return body.items!.map(i => ({ counter: i.kind === 'contact' ? 'info' : i.kind, id: i.id, given: i.revision }))
    default: return []
  }
}

async function current(db: DbOrTx, counter: Counter, id: string): Promise<{ projectId: string, revision: number } | undefined> {
  switch (counter) {
    case 'version': return (await db.select({ projectId: deliverables.projectId, revision: deliverableVersions.revision }).from(deliverableVersions)
      .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).where(eq(deliverableVersions.id, id)))[0]
    case 'update': return (await db.select({ projectId: projectUpdates.projectId, revision: projectUpdates.version }).from(projectUpdates).where(eq(projectUpdates.id, id)))[0]
    case 'ask': return (await db.select({ projectId: clientAsks.projectId, revision: clientAsks.version }).from(clientAsks).where(eq(clientAsks.id, id)))[0]
    case 'link': return (await db.select({ projectId: projectLinks.projectId, revision: projectLinks.version }).from(projectLinks).where(eq(projectLinks.id, id)))[0]
    case 'info': return (await db.select({ projectId: projects.id, revision: projects.clientInfoRevision }).from(projects).where(eq(projects.id, id)))[0]
    case 'project': return (await db.select({ projectId: projects.id, revision: projects.version }).from(projects).where(eq(projects.id, id)))[0]
    case 'milestone': {
      const [m] = await db.select({ projectId: milestones.projectId, at: milestones.updatedAt }).from(milestones).where(eq(milestones.id, id))
      return m && { projectId: m.projectId, revision: m.at.getTime() }
    }
  }
}

/** How much the earlier steps move a counter; null = to a value nobody can know yet (a milestone's is an instant). */
async function movedBy(db: DbOrTx, earlier: ProposalOperation[], counter: Counter, id: string) {
  const on = (op: ProposalOperation, ...names: string[]) => names.includes(op.operation) && op.params?.id === id
  const count = (matches: (op: ProposalOperation, body: Body) => boolean) => earlier.filter(op => matches(op, (op.body ?? {}) as Body)).length
  switch (counter) {
    case 'update': return count(op => on(op, 'editUpdate'))
    case 'ask': return count(op => on(op, 'updateClientAsk'))
    case 'info': return count((op, b) => on(op, 'setProjectPortal') && [b.clientObjective, b.clientStatus, b.contactId].some(v => v !== undefined))
    case 'project': return count(op => on(op, 'setProjectPortal', 'updateProject'))
    case 'milestone': return earlier.some(op => ['updateMilestone', 'setMilestoneShareDraft'].includes(op.operation) && op.params?.mid === id) ? null : 0
    case 'link': {
      const [link] = await db.select({ replacesId: projectLinks.replacesId }).from(projectLinks).where(eq(projectLinks.id, id))
      return count(op => on(op, 'updateProjectLink') || (op.operation === 'updateProjectLink' && op.params?.id === link?.replacesId))
    }
    case 'version': {
      const [file] = await db.select({ id: deliverables.id, title: deliverables.title }).from(deliverableVersions)
        .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).where(eq(deliverableVersions.id, id))
      let title = file?.title
      // Renaming the file moves its drafts too; writing the same title again does not.
      return count((op, b) => {
        if (on(op, 'updateVersion')) return true
        if (op.operation !== 'updateDeliverable' || op.params?.id !== file?.id || b.title === undefined || b.title.trim() === title) return false
        title = b.title.trim()
        return true
      })
    }
  }
}

/** Records the reviewed revision of every step that publishes; one given ahead of what exists is refused. */
export async function bindReviewedRevisions(db: DbOrTx, ops: ProposalOperation[]) {
  for (const [step, op] of ops.entries()) {
    for (const { counter, id, given, record } of publishedBy(op)) {
      const now = await current(db, counter, id)
      // A batch only answers for its own project: another one's drafts read as missing.
      if (!now || (op.operation === 'publishPortal' && now.projectId !== op.params?.id)) continue
      const moved = await movedBy(db, ops.slice(0, step), counter, id)
      if (moved === null) continue
      const expected = now.revision + moved
      if (given === undefined) record?.(expected)
      else if (given > expected) fail(409, 'stale', { step })
    }
  }
}
