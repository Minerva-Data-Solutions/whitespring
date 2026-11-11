// Planned blocks: a person's reservation of time for a task. Never touches due dates or time entries.
import { and, asc, eq, gt, inArray, lt, ne, or, sql } from 'drizzle-orm'
import { addDays, fromZoned, secondsByLocalDay, toZoned } from '../../shared/utils/tz'
import { getDb, type DbOrTx } from '../database'
import { plannedBlocks, projects, tasks, user } from '../database/schema'
import { requireInternalUser, type Actor } from './access/actor'
import { taskLabels, visibleTaskIds } from './access/scope'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { getSettings } from './settings'
import { overlapsBusy } from './calendar-sync/busy'
import { queuePublish, queueUnpublish } from './calendar-sync/publish'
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
  return { ...b!, ...(await overlapsOf(db, actor, b!)), overlapsBusy: await overlapsBusy(b!.userId, b!.startsAt, b!.endsAt) }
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
  await queuePublish(db, [b!.id]) // the person's connected calendar (calendari-real)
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
  // Another person: the event leaves the old calendar and goes to the new one.
  if (patch.userId && patch.userId !== current.userId) await queueUnpublish(db, id)
  await queuePublish(db, [id])
  return view(db, actor, id)
}

export async function deleteBlock(actor: Actor, id: string) {
  const db = getDb()
  await requireBlock(actor, id, db)
  await queueUnpublish(db, id)
  await db.delete(plannedBlocks).where(eq(plannedBlocks.id, id))
}

/**
 * Duplicate or repeat a block: one copy per offset in civil days, at the same local wall-clock time in the
 * installation zone (so a 09:00 block stays at 09:00 across a DST change). All copies or none; same person, task and
 * note. Idempotent with `Idempotency-Key`.
 */
export async function copyBlock(actor: Actor, id: string, days: number[], key?: string) {
  const db = getDb()
  const src = await requireBlock(actor, id, db)
  await requireVisibleTask(actor, src.taskId)
  if (src.userId !== actor.userId || actor.kind !== 'person') await requireInternalUser(db, src.userId, { personOnly: true })
  await assertTaskForPerson(db, src.taskId, src.userId)
  const { timezone } = await getSettings()
  const s = toZoned(src.startsAt, timezone)
  const minutes = Math.round((src.endsAt.getTime() - src.startsAt.getTime()) / 60000)
  const ids = await onceByKey(actor.userId, key, `planning.copy:${id}`, async (tx) => {
    const rows = await tx.insert(plannedBlocks).values([...new Set(days)].sort((a, b) => a - b).map((n) => {
      const startsAt = fromZoned(addDays(s.date, n), s.minutes, timezone)
      return { userId: src.userId, taskId: src.taskId, startsAt, endsAt: new Date(startsAt.getTime() + minutes * 60000), note: src.note, displayTz: timezone }
    })).returning({ id: plannedBlocks.id })
    return rows.map(r => r.id)
  })
  await queuePublish(db, ids)
  return Promise.all(ids.map(b => view(db, actor, b)))
}

/**
 * Planned minutes per person and local day, counting only blocks the actor may see (another person's block on a
 * task the actor cannot see — a personal area, a private area — never adds to the total, not even as a number).
 * Blocks crossing midnight are split between the days.
 */
export async function planningLoad(actor: Actor, f: { from: string, to: string }) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const dates: string[] = []
  for (let d = f.from; d < f.to && dates.length <= 42; d = addDays(d, 1)) dates.push(d)
  if (!dates.length || dates.length > 42) fail(400, 'invalid_interval')
  const { timezone } = await getSettings()
  const from = fromZoned(f.from, 0, timezone)
  const to = fromZoned(f.to, 0, timezone)
  const db = getDb()
  const people = await db.select({ id: user.id, name: user.name }).from(user)
    .where(and(inArray(user.role, ['admin', 'member']), eq(user.kind, 'person'), sql`coalesce(${user.banned}, false) = false`)).orderBy(asc(user.name))
  const blocks = await db.select({ userId: plannedBlocks.userId, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt }).from(plannedBlocks)
    .where(and(blockVisible(actor), lt(plannedBlocks.startsAt, to), gt(plannedBlocks.endsAt, from)))
  return {
    from: f.from, to: f.to, timezone,
    people: people.map((p) => {
      const secs = secondsByLocalDay(blocks.filter(b => b.userId === p.id).map(b => ({ startedAt: b.startsAt, endedAt: b.endsAt })), f.from, f.to, timezone)
      return { userId: p.id, userName: p.name, days: dates.map(date => ({ date, minutes: Math.round((secs.get(date) ?? 0) / 60) })) }
    }),
  }
}
