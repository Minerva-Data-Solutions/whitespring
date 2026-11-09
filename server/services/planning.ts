// Planned blocks: a person's reservation of time for a task. Never touches due dates or time entries.
import { and, asc, eq, gt, lt, ne, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { plannedBlocks, projects, tasks, user } from '../database/schema'
import { requireInternalUser, type Actor } from './access/actor'
import { taskLabels, visibleTaskIds } from './access/scope'
import { fail, notFound } from './errors'
import { getSettings } from './settings'
import { assertTaskForPerson, requireVisibleTask } from './tasks'

/** Block projection for an actor; task/project names are redacted when the actor can no longer see the task. */
function blockView(actor: Actor) {
  return {
    id: plannedBlocks.id, userId: plannedBlocks.userId, userName: user.name,
    ...taskLabels(actor, plannedBlocks.taskId),
    startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt,
    displayTz: plannedBlocks.displayTz, note: plannedBlocks.note, version: plannedBlocks.version,
  }
}

const withTask = (db: DbOrTx, actor: Actor) => db.select(blockView(actor)).from(plannedBlocks)
  .innerJoin(tasks, eq(tasks.id, plannedBlocks.taskId))
  .innerJoin(projects, eq(projects.id, tasks.projectId))
  .innerJoin(user, eq(user.id, plannedBlocks.userId))

/** Own blocks always; other people's blocks only on tasks the actor can see. */
const blockVisible = (actor: Actor) => or(eq(plannedBlocks.userId, actor.userId), sql`${plannedBlocks.taskId} in (${visibleTaskIds(actor)})`)

export async function listBlocks(actor: Actor, f: { from: Date, to: Date, userId?: string }) {
  return withTask(getDb(), actor).where(and(
    blockVisible(actor),
    f.userId ? eq(plannedBlocks.userId, f.userId) : eq(plannedBlocks.userId, actor.userId),
    lt(plannedBlocks.startsAt, f.to), gt(plannedBlocks.endsAt, f.from),
  )).orderBy(asc(plannedBlocks.startsAt))
}

/** Overlaps are allowed but reported, so the UI warns; nothing else moves. Only blocks the actor may see are named. */
async function overlapsOf(db: DbOrTx, actor: Actor, b: { id: string, userId: string, startsAt: Date, endsAt: Date }) {
  const rows = await db.select({ id: plannedBlocks.id, visible: sql<boolean>`${blockVisible(actor)}` }).from(plannedBlocks).where(and(
    eq(plannedBlocks.userId, b.userId), ne(plannedBlocks.id, b.id), lt(plannedBlocks.startsAt, b.endsAt), gt(plannedBlocks.endsAt, b.startsAt),
  ))
  return { overlaps: rows.filter(r => r.visible).map(r => r.id), hasOverlap: rows.length > 0 }
}

async function view(db: DbOrTx, actor: Actor, id: string) {
  const [b] = await withTask(db, actor).where(eq(plannedBlocks.id, id))
  return { ...b!, ...(await overlapsOf(db, actor, b!)) }
}

function assertRange(startsAt: Date, endsAt: Date) {
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) fail(400, 'invalid_interval')
  if (endsAt.getTime() - startsAt.getTime() > 24 * 3600_000) fail(400, 'block_too_long')
}

export interface BlockInput { taskId: string, startsAt: Date, endsAt: Date, note?: string | null, userId?: string }

export async function createBlock(actor: Actor, input: BlockInput) {
  assertRange(input.startsAt, input.endsAt)
  const db = getDb()
  await requireVisibleTask(actor, input.taskId)
  const userId = input.userId ?? actor.userId
  // Blocks belong to people; an agent may plan a person's week but never owns blocks.
  if (userId !== actor.userId || actor.kind !== 'person') await requireInternalUser(db, userId, { personOnly: true })
  await assertTaskForPerson(db, input.taskId, userId)
  const { timezone } = await getSettings()
  const [b] = await db.insert(plannedBlocks).values({
    userId, taskId: input.taskId, startsAt: input.startsAt, endsAt: input.endsAt, note: input.note ?? null, displayTz: timezone,
  }).returning({ id: plannedBlocks.id })
  return view(db, actor, b!.id)
}

async function requireBlock(actor: Actor, id: string, db: DbOrTx) {
  const [b] = await db.select().from(plannedBlocks).where(and(eq(plannedBlocks.id, id), blockVisible(actor)))
  return b ?? notFound()
}

/** Move / resize / edit with optimistic concurrency: an old tab gets 409 instead of overwriting newer planning. */
export async function updateBlock(actor: Actor, id: string, version: number, patch: Partial<BlockInput>) {
  const db = getDb()
  const current = await requireBlock(actor, id, db)
  if (patch.taskId) await requireVisibleTask(actor, patch.taskId)
  if (patch.userId && patch.userId !== current.userId) await requireInternalUser(db, patch.userId, { personOnly: true })
  if (patch.taskId || patch.userId) await assertTaskForPerson(db, patch.taskId ?? current.taskId, patch.userId ?? current.userId)
  assertRange(patch.startsAt ?? current.startsAt, patch.endsAt ?? current.endsAt)
  const [b] = await db.update(plannedBlocks).set({ ...patch, version: sql`${plannedBlocks.version} + 1`, updatedAt: new Date() })
    .where(and(eq(plannedBlocks.id, id), eq(plannedBlocks.version, version))).returning({ id: plannedBlocks.id })
  if (!b) fail(409, 'stale')
  return view(db, actor, id)
}

export async function deleteBlock(actor: Actor, id: string) {
  const db = getDb()
  await requireBlock(actor, id, db)
  await db.delete(plannedBlocks).where(eq(plannedBlocks.id, id))
}
