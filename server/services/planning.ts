// Planned blocks: a person's reservation of time for a task. Never touches due dates or time entries.
import { and, asc, eq, gt, lt, ne, or, sql } from 'drizzle-orm'
import { addDays, fromZoned, secondsByLocalDay, toZoned } from '../../shared/utils/tz'
import { getDb, type DbOrTx } from '../database'
import { plannedBlocks, projects, tasks, user } from '../database/schema'
import { type Actor, activePeople, requireInternalUser } from './access/actor'
import { taskLabels, visibleTaskIds } from './access/scope'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { getSettings } from './settings'
import { busyIntervals, overlapsBusy } from './calendar-sync/busy'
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

/**
 * What a block would collide with, without saving (Avui, today-cockpit OR-2): other blocks of the person (named only
 * when visible) and busy time of the connected calendar, as intervals. `ignoreId` leaves the block being moved out.
 */
export async function previewBlock(actor: Actor, q: { taskId?: string, userId?: string, startsAt: Date, endsAt: Date, ignoreId?: string }) {
  if (actor.role === 'client') fail(403, 'forbidden')
  assertRange(q.startsAt, q.endsAt)
  const db = getDb()
  const userId = q.userId ?? actor.userId
  if (userId !== actor.userId) await requireInternalUser(db, userId, { personOnly: true })
  if (q.taskId) await requireVisibleTask(actor, q.taskId)
  const rows = await db.select({ id: plannedBlocks.id, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt, visible: sql<boolean>`${blockVisible(actor)}` })
    .from(plannedBlocks).where(and(
      eq(plannedBlocks.userId, userId), q.ignoreId ? ne(plannedBlocks.id, q.ignoreId) : undefined,
      lt(plannedBlocks.startsAt, q.endsAt), gt(plannedBlocks.endsAt, q.startsAt),
    ))
  const clip = (s: Date, e: Date) => ({ startsAt: new Date(Math.max(s.getTime(), q.startsAt.getTime())), endsAt: new Date(Math.min(e.getTime(), q.endsAt.getTime())) })
  const busy = await busyIntervals(userId, q.startsAt, q.endsAt)
  return {
    startsAt: q.startsAt, endsAt: q.endsAt,
    overlaps: rows.filter(r => r.visible).map(r => ({ blockId: r.id, ...clip(r.startsAt, r.endsAt) })),
    hasOverlap: rows.length > 0,
    busy: busy.map(b => clip(b.startsAt, b.endsAt)),
  }
}

/**
 * A block that has already started: what has passed stays, the rest moves to [startsAt, endsAt) or is dropped
 * (today-cockpit OR-2). One transaction; never touches time entries or the timer. `now` is cut to the minute.
 */
export async function moveRemaining(actor: Actor, id: string, input: { version: number, startsAt?: Date, endsAt?: Date, drop?: boolean }, key?: string, now = new Date()) {
  const db = getDb()
  const cut = new Date(Math.floor(now.getTime() / 60_000) * 60_000)
  if (!input.drop) {
    if (!input.startsAt || !input.endsAt) fail(400, 'invalid_interval')
    assertRange(input.startsAt!, input.endsAt!)
  }
  const { timezone } = await getSettings()
  // Checks run inside the idempotent transaction: a retry with the same key gets the first answer, not a 409.
  const ids = await onceByKey(actor.userId, key, `planning.remaining:${id}`, async (tx) => {
    const current = await requireBlock(actor, id, tx)
    if (current.version !== input.version) fail(409, 'stale')
    if (!(current.startsAt < cut && cut < current.endsAt)) fail(409, 'block_not_started')
    const [task] = await tx.select({ status: tasks.status }).from(tasks).where(eq(tasks.id, current.taskId))
    if (task?.status === 'done') fail(409, 'task_done')
    if (current.userId !== actor.userId || actor.kind !== 'person') await requireInternalUser(tx, current.userId, { personOnly: true })
    const [b] = await tx.update(plannedBlocks).set({ endsAt: cut, version: sql`${plannedBlocks.version} + 1`, updatedAt: new Date() })
      .where(and(eq(plannedBlocks.id, id), eq(plannedBlocks.version, input.version))).returning({ id: plannedBlocks.id })
    if (!b) fail(409, 'stale')
    if (input.drop) return { cut: id, moved: null as string | null }
    const [n] = await tx.insert(plannedBlocks).values({
      userId: current.userId, taskId: current.taskId, startsAt: input.startsAt!, endsAt: input.endsAt!, note: current.note, displayTz: timezone,
    }).returning({ id: plannedBlocks.id })
    return { cut: id, moved: n!.id as string | null }
  })
  await queuePublish(db, [ids.cut, ...(ids.moved ? [ids.moved] : [])])
  return { cut: await view(db, actor, ids.cut), moved: ids.moved ? await view(db, actor, ids.moved) : null }
}

/** Delete a block; with `version`, only that version (409 `stale` and nothing changes if someone edited it since). */
export async function deleteBlock(actor: Actor, id: string, version?: number) {
  await requireBlock(actor, id, getDb())
  await getDb().transaction(async (tx) => {
    await queueUnpublish(tx, id)
    const gone = await tx.delete(plannedBlocks).where(and(eq(plannedBlocks.id, id), version == null ? undefined : eq(plannedBlocks.version, version))).returning({ id: plannedBlocks.id })
    if (!gone.length) fail(409, 'stale')
  })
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
    .where(and(activePeople())).orderBy(asc(user.name))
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
