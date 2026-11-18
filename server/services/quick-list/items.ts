// Quick list (v0.11.0, quick-list-goals 02–03): small things for a day, private to their owner. Only the owner and
// the assistants acting as that person reach them; company agent identities get 403 and anyone else's id answers like
// one that does not exist. Carry-over and «needs a decision» are computed when read, in the installation time zone,
// never by a nightly job, and so are repeating items (quick-list-goals 07): reading the list creates the occurrence
// that is due and marks the previous open one «missed». Nothing here is audited: the list is private and nothing in it
// is outward.
import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, goals, projects, quickItems, quickSeries, tasks, type RepeatRule } from '../../database/schema'
import { addDays } from '../../../shared/utils/tz'
import { requireInternalUser, requirePerson, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { renderMarkdown } from '../markdown'
import { localNow } from '../pipeline/next-steps'
import { requireVisibleProject } from '../projects'
import { emitEvent, taskEventData } from '../automations/events'
import { checkReached, goalVisible, requireItemGoal } from '../goals/goals'
import { notifyTaskAssigned } from '../notifications'
import { firstOnOrAfter, latestOnOrBefore } from './repeat'

/** Days an open item may carry over before it waits for a decision (quick-list-goals 03). */
export const DECIDE_AFTER_DAYS = 5
/** Days after today shown on Today, folded (quick-list-goals 03). */
export const DAYS_AHEAD = 7

export interface ItemInput { title: string, note?: string | null, day?: string | null, clientId?: string | null, projectId?: string | null, goalId?: string | null, repeat?: RepeatRule | null }
export interface SeriesInput { title?: string, note?: string | null, repeat?: RepeatRule, clientId?: string | null, projectId?: string | null, version: number }
export interface MoveInput { day?: string | null, beforeId?: string | null, afterId?: string | null, version: number }

function requireOwner(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
  requirePerson(actor)
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

// The project's name only while the owner can still see it: a link never reveals a project they lost access to.
const select = (db: DbOrTx, actor: Actor) => db.select({
  id: quickItems.id, title: quickItems.title, note: quickItems.note, day: quickItems.day, plannedOn: quickItems.plannedOn,
  position: quickItems.position, status: quickItems.status, doneOn: quickItems.doneOn, doneAt: quickItems.doneAt,
  clientId: quickItems.clientId, clientName: clientAccounts.name, projectId: projects.id, projectName: projects.name,
  goalId: goals.id, goalTitle: goals.title, goalScope: goals.scope, taskId: quickItems.taskId,
  seriesId: quickSeries.id, seriesRule: quickSeries.rule, seriesVersion: quickSeries.version, occurrenceOn: quickItems.occurrenceOn,
  version: quickItems.version, createdAt: quickItems.createdAt, updatedAt: quickItems.updatedAt,
}).from(quickItems)
  .leftJoin(quickSeries, and(eq(quickSeries.id, quickItems.seriesId), isNull(quickSeries.stoppedAt)))
  .leftJoin(clientAccounts, eq(clientAccounts.id, quickItems.clientId))
  .leftJoin(goals, and(eq(goals.id, quickItems.goalId), goalVisible(actor)))
  .leftJoin(projects, and(eq(projects.id, quickItems.projectId), projectVisible(actor)))

type Row = Awaited<ReturnType<ReturnType<typeof select>['where']>>[number]

function view(r: Row, today: string) {
  const carried = r.status === 'open' && r.day && r.day < today ? daysBetween(r.day, today) : 0
  return {
    id: r.id, title: r.title, note: r.note, noteHtml: r.note ? renderMarkdown(r.note) : null, day: r.day, plannedOn: r.plannedOn,
    status: r.status, doneOn: r.doneOn, doneAt: r.doneAt, carriedDays: carried,
    client: r.clientId && r.clientName ? { id: r.clientId, name: r.clientName } : null,
    project: r.projectId && r.projectName ? { id: r.projectId, name: r.projectName } : null,
    taskId: r.taskId,
    goal: r.goalId && r.goalTitle ? { id: r.goalId, title: r.goalTitle, scope: r.goalScope! } : null,
    series: r.seriesId && r.seriesRule ? { id: r.seriesId, rule: r.seriesRule, version: r.seriesVersion! } : null,
    occurrenceOn: r.occurrenceOn,
    version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
  }
}
export type QuickItem = ReturnType<typeof view>

const order = [sql`${quickItems.status} = 'done'`, asc(quickItems.position), asc(quickItems.createdAt)]

/**
 * Today's view: today (with what carried over and what was done today, struck through at the end), the next 7 days,
 * later days, items with no day, and the ones carried 5 days or more, which wait for a decision.
 */
export async function getQuickList(actor: Actor, now = new Date()) {
  requireOwner(actor)
  const { date: today } = await localNow(now)
  const upcoming = await materialize(actor.userId, today)
  const horizon = addDays(today, DAYS_AHEAD)
  const rows = await select(getDb(), actor).where(and(
    eq(quickItems.ownerId, actor.userId),
    or(eq(quickItems.status, 'open'), eq(quickItems.doneOn, today), and(gte(quickItems.day, today), lte(quickItems.day, horizon))),
  )).orderBy(...order)
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => {
    const day = addDays(today, i)
    return { day, items: [] as QuickItem[], upcoming: upcoming.filter(u => u.day === day && i > 0).map(({ seriesId, title }) => ({ seriesId, title })) }
  })
  const out = { today, decide: [] as QuickItem[], days, later: [] as QuickItem[], noDay: [] as QuickItem[] }
  for (const r of rows) {
    const it = view(r, today)
    // A repeating item is replaced by its next occurrence instead of waiting for a decision.
    if (it.status === 'open' && it.carriedDays >= DECIDE_AFTER_DAYS && !it.series) out.decide.push(it)
    else if (!it.day) (it.status === 'done' ? days[0]!.items : out.noDay).push(it)
    else if (it.day <= today) days[0]!.items.push(it)
    else if (it.day <= horizon) days[daysBetween(today, it.day)]!.items.push(it)
    else out.later.push(it)
  }
  return out
}

export interface DoneFilter { status?: ('done' | 'missed')[], from?: string, to?: string, limit?: number }

/** The «Done» history (and missed repetitions), newest first, by the day it was done or was due. */
export async function listDone(actor: Actor, f: DoneFilter = {}) {
  requireOwner(actor)
  const { date: today } = await localNow()
  const on = sql<string>`coalesce(${quickItems.doneOn}, ${quickItems.occurrenceOn}, ${quickItems.day})`
  const rows = await select(getDb(), actor).where(and(
    eq(quickItems.ownerId, actor.userId), inArray(quickItems.status, f.status?.length ? f.status : ['done']),
    f.from ? sql`${on} >= ${f.from}` : undefined, f.to ? sql`${on} <= ${f.to}` : undefined,
  )).orderBy(sql`${on} desc`, desc(quickItems.doneAt)).limit(Math.min(f.limit ?? 200, 500))
  return rows.map(r => view(r, today))
}

export async function getItem(actor: Actor, id: string, db: DbOrTx = getDb()) {
  requireOwner(actor)
  const { date: today } = await localNow()
  const [r] = await select(db, actor).where(and(eq(quickItems.id, id), eq(quickItems.ownerId, actor.userId)))
  return r ? view(r, today) : notFound()
}

/** The owner's row, locked; another person's id is «not found», like one that does not exist. */
async function ownRow(tx: DbOrTx, actor: Actor, id: string) {
  const [r] = await tx.select().from(quickItems).where(and(eq(quickItems.id, id), eq(quickItems.ownerId, actor.userId))).for('update')
  return r ?? notFound()
}

async function checkLinks(actor: Actor, db: DbOrTx, input: { clientId?: string | null, projectId?: string | null, goalId?: string | null }) {
  if (input.goalId) await requireItemGoal(db, actor, input.goalId)
  if (input.clientId) {
    const [c] = await db.select({ id: clientAccounts.id }).from(clientAccounts).where(eq(clientAccounts.id, input.clientId))
    if (!c) fail(400, 'invalid_relation')
  }
  if (input.projectId) await requireVisibleProject(actor, input.projectId, db)
}

/** Serialises the owner's reordering so two moves never interleave their positions. */
const lockList = (tx: DbOrTx, ownerId: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`quick-list:${ownerId}`}))`)

async function nextPosition(tx: DbOrTx, ownerId: string) {
  const [m] = await tx.select({ max: sql<number | null>`max(${quickItems.position})` }).from(quickItems).where(eq(quickItems.ownerId, ownerId))
  return (m?.max ?? 0) + 1
}

export async function createItem(actor: Actor, input: ItemInput, key?: string) {
  requireOwner(actor)
  const db = getDb()
  await checkLinks(actor, db, input)
  const id = await onceByKey(actor.userId, key, 'quick-items.create', async (tx) => {
    await lockList(tx, actor.userId)
    if (input.repeat) return insertSeries(tx, actor, input as ItemInput & { repeat: RepeatRule })
    const [row] = await tx.insert(quickItems).values({
      ownerId: actor.userId, title: input.title.trim(), note: input.note?.trim() || null, day: input.day ?? null, plannedOn: input.day ?? null,
      position: await nextPosition(tx, actor.userId), clientId: input.clientId ?? null, projectId: input.projectId ?? null, goalId: input.goalId ?? null,
    }).returning({ id: quickItems.id })
    return row!.id
  })
  return getItem(actor, id)
}

/** Edit what, the note, the day or the links (optimistic `version`). A new day puts it at the end of the list. */
export async function updateItem(actor: Actor, id: string, input: Partial<ItemInput> & { version: number }) {
  requireOwner(actor)
  const db = getDb()
  await checkLinks(actor, db, input)
  await db.transaction(async (tx) => {
    await lockList(tx, actor.userId)
    const r = await ownRow(tx, actor, id)
    if (r.version !== input.version) fail(409, 'stale')
    const dayChanged = input.day !== undefined && input.day !== r.day
    await tx.update(quickItems).set({
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
      ...(dayChanged ? { day: input.day ?? null, plannedOn: r.plannedOn ?? input.day ?? null, position: await nextPosition(tx, actor.userId) } : {}),
      ...(input.clientId !== undefined ? { clientId: input.clientId } : {}),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
      ...(input.goalId !== undefined ? { goalId: input.goalId } : {}),
      version: sql`${quickItems.version} + 1`, updatedAt: new Date(),
    }).where(eq(quickItems.id, id))
    if (input.goalId) await checkReached(tx, input.goalId, actor)
  })
  return getItem(actor, id)
}

/**
 * Move to another day (`day`, null = no day) and/or reorder: before or after another open item of the owner, else to
 * the end. Moving it by hand restarts its carry-over count, since the count is today − day.
 */
export async function moveItem(actor: Actor, id: string, input: MoveInput) {
  requireOwner(actor)
  const anchorId = input.beforeId ?? input.afterId ?? null
  if (anchorId === id) fail(400, 'validation_error', { issues: [{ path: input.beforeId ? 'beforeId' : 'afterId', code: 'self' }] })
  await getDb().transaction(async (tx) => {
    await lockList(tx, actor.userId)
    const r = await ownRow(tx, actor, id)
    if (r.version !== input.version) fail(409, 'stale')
    if (r.status !== 'open') fail(409, 'quick_item_done')
    const open = (await tx.select({ id: quickItems.id }).from(quickItems)
      .where(and(eq(quickItems.ownerId, actor.userId), eq(quickItems.status, 'open'))).orderBy(asc(quickItems.position), asc(quickItems.createdAt))).map(x => x.id)
    const ids = open.filter(x => x !== id)
    let at = ids.length
    if (anchorId) {
      const i = ids.indexOf(anchorId)
      if (i < 0) notFound()
      at = input.beforeId ? i : i + 1
    }
    ids.splice(at, 0, id)
    if (ids.length) {
      const list = sql.join(ids.map(x => sql`${x}`), sql`, `)
      await tx.execute(sql`update quick_items q set position = v.pos from unnest(array[${list}]::uuid[]) with ordinality as v(id, pos) where q.id = v.id and q.position is distinct from v.pos`)
    }
    const day = input.day !== undefined ? input.day : r.day
    await tx.update(quickItems).set({
      day, plannedOn: r.plannedOn ?? day, version: sql`${quickItems.version} + 1`, updatedAt: new Date(),
    }).where(eq(quickItems.id, id))
  })
  return getItem(actor, id)
}

/** Done on today's civil day; it stays on its day, struck through, until tomorrow. */
export async function completeItem(actor: Actor, id: string, input: { version: number }) {
  requireOwner(actor)
  const { date: today } = await localNow()
  await getDb().transaction(async (tx) => {
    const r = await ownRow(tx, actor, id)
    if (r.version !== input.version) fail(409, 'stale')
    if (r.status === 'done') return
    // A missed repetition can still be done later: it leaves the history as done.
    await tx.update(quickItems).set({ status: 'done', doneOn: today, doneAt: new Date(), version: sql`${quickItems.version} + 1`, updatedAt: new Date() }).where(eq(quickItems.id, id))
    await checkReached(tx, r.goalId, actor)
  })
  return getItem(actor, id)
}

export async function reopenItem(actor: Actor, id: string, input: { version: number }) {
  requireOwner(actor)
  await getDb().transaction(async (tx) => {
    await lockList(tx, actor.userId)
    const r = await ownRow(tx, actor, id)
    if (r.version !== input.version) fail(409, 'stale')
    if (r.status === 'open') return
    if (r.seriesId) {
      const [other] = await tx.select({ id: quickItems.id }).from(quickItems).where(and(eq(quickItems.seriesId, r.seriesId), eq(quickItems.status, 'open'), ne(quickItems.id, id)))
      if (other) fail(409, 'quick_series_open')
    }
    await tx.update(quickItems).set({ status: 'open', doneOn: null, doneAt: null, position: await nextPosition(tx, actor.userId), version: sql`${quickItems.version} + 1`, updatedAt: new Date() }).where(eq(quickItems.id, id))
  })
  return getItem(actor, id)
}

/**
 * Deleted for real (quick-list-goals 02): nothing of it is kept. For a repetition, `series` deletes the whole series
 * too (its open occurrence included; done and missed ones stay in the history, unlinked); otherwise only this one goes
 * and the series carries on with the next.
 */
export async function deleteItem(actor: Actor, id: string, opts: { series?: boolean } = {}) {
  requireOwner(actor)
  await getDb().transaction(async (tx) => {
    await lockList(tx, actor.userId)
    const r = await ownRow(tx, actor, id)
    await tx.delete(quickItems).where(eq(quickItems.id, id))
    if (opts.series && r.seriesId) {
      await tx.delete(quickItems).where(and(eq(quickItems.seriesId, r.seriesId), eq(quickItems.status, 'open')))
      await tx.delete(quickSeries).where(and(eq(quickSeries.id, r.seriesId), eq(quickSeries.ownerId, actor.userId)))
    }
  })
  return { ok: true as const }
}

// ── Repetitions (quick-list-goals 07) ────────────────────────────────────────────────────────────────────────────

/** A new series and its first occurrence: the first day of the rule on or after the given day (default today). */
async function insertSeries(tx: DbOrTx, actor: Actor, input: ItemInput & { repeat: RepeatRule }) {
  const { date: today } = await localNow()
  const startsOn = input.day ?? today
  const first = firstOnOrAfter(input.repeat, startsOn, startsOn)
  if (!first) fail(400, 'invalid_repeat')
  const [series] = await tx.insert(quickSeries).values({
    ownerId: actor.userId, title: input.title.trim(), note: input.note?.trim() || null, rule: input.repeat, startsOn, lastOn: first,
    clientId: input.clientId ?? null, projectId: input.projectId ?? null,
  }).returning({ id: quickSeries.id })
  const [row] = await tx.insert(quickItems).values({
    ownerId: actor.userId, title: input.title.trim(), note: input.note?.trim() || null, day: first, plannedOn: first, occurrenceOn: first,
    seriesId: series!.id, position: await nextPosition(tx, actor.userId), clientId: input.clientId ?? null, projectId: input.projectId ?? null,
  }).returning({ id: quickItems.id })
  return row!.id
}

/**
 * Bring the owner's series up to `today`: where an occurrence is due that was not created yet, the open one (if any)
 * becomes «missed» and the new one is created, in one transaction under the owner's lock, so two reads at once create
 * it once. Returns the next occurrence of each series within the next 7 days, shown as «planned».
 */
export async function materialize(ownerId: string, today: string) {
  const db = getDb()
  const active = await db.select().from(quickSeries).where(and(eq(quickSeries.ownerId, ownerId), isNull(quickSeries.stoppedAt)))
  const due = active.map(s => ({ s, at: latestOnOrBefore(s.rule, s.startsOn, today) })).filter(x => x.at && (!x.s.lastOn || x.at > x.s.lastOn))
  if (due.length) {
    await db.transaction(async (tx) => {
      await lockList(tx, ownerId)
      for (const { s, at } of due) {
        const [fresh] = await tx.select({ lastOn: quickSeries.lastOn, stoppedAt: quickSeries.stoppedAt }).from(quickSeries).where(eq(quickSeries.id, s.id))
        if (!fresh || fresh.stoppedAt || (fresh.lastOn && fresh.lastOn >= at!)) continue
        await tx.update(quickItems).set({ status: 'missed', version: sql`${quickItems.version} + 1`, updatedAt: new Date() })
          .where(and(eq(quickItems.seriesId, s.id), eq(quickItems.status, 'open')))
        await tx.insert(quickItems).values({
          ownerId, title: s.title, note: s.note, day: at, plannedOn: at, occurrenceOn: at, seriesId: s.id,
          position: await nextPosition(tx, ownerId), clientId: s.clientId, projectId: s.projectId,
        }).onConflictDoNothing()
        await tx.update(quickSeries).set({ lastOn: at, updatedAt: new Date() }).where(eq(quickSeries.id, s.id))
      }
    })
  }
  const horizon = addDays(today, DAYS_AHEAD)
  return active.flatMap((s) => {
    const last = due.find(d => d.s.id === s.id)?.at ?? s.lastOn ?? today
    const next = firstOnOrAfter(s.rule, s.startsOn, addDays(last > today ? last : today, 1))
    return next && next <= horizon ? [{ seriesId: s.id, title: s.title, day: next }] : []
  })
}

async function ownSeries(tx: DbOrTx, actor: Actor, id: string) {
  const [s] = await tx.select().from(quickSeries).where(and(eq(quickSeries.id, id), eq(quickSeries.ownerId, actor.userId))).for('update')
  if (!s) notFound()
  if (s!.stoppedAt) fail(409, 'quick_series_stopped')
  return s!
}

/**
 * Edit a series: what, the note, the links or the rule. It applies from the next occurrence; the open one stays as it
 * is. A new rule is anchored at today, so «every N» counts from now.
 */
export async function updateSeries(actor: Actor, id: string, input: SeriesInput) {
  requireOwner(actor)
  const db = getDb()
  await checkLinks(actor, db, input)
  const { date: today } = await localNow()
  await db.transaction(async (tx) => {
    const s = await ownSeries(tx, actor, id)
    if (s.version !== input.version) fail(409, 'stale')
    if (input.repeat && !firstOnOrAfter(input.repeat, today, today)) fail(400, 'invalid_repeat')
    await tx.update(quickSeries).set({
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
      ...(input.repeat ? { rule: input.repeat, startsOn: today } : {}),
      ...(input.clientId !== undefined ? { clientId: input.clientId } : {}),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
      version: sql`${quickSeries.version} + 1`, updatedAt: new Date(),
    }).where(eq(quickSeries.id, id))
  })
  return getSeries(actor, id)
}

/** Stop repeating: no more occurrences; the open one stays as a plain item. */
export async function stopSeries(actor: Actor, id: string, input: { version: number }) {
  requireOwner(actor)
  await getDb().transaction(async (tx) => {
    const s = await ownSeries(tx, actor, id)
    if (s.version !== input.version) fail(409, 'stale')
    await tx.update(quickSeries).set({ stoppedAt: new Date(), version: sql`${quickSeries.version} + 1`, updatedAt: new Date() }).where(eq(quickSeries.id, id))
    await tx.update(quickItems).set({ seriesId: null, occurrenceOn: null, version: sql`${quickItems.version} + 1`, updatedAt: new Date() })
      .where(and(eq(quickItems.seriesId, id), eq(quickItems.status, 'open')))
  })
  return getSeries(actor, id)
}

export async function getSeries(actor: Actor, id: string) {
  requireOwner(actor)
  const [s] = await getDb().select().from(quickSeries).where(and(eq(quickSeries.id, id), eq(quickSeries.ownerId, actor.userId)))
  if (!s) notFound()
  return { id: s!.id, title: s!.title, note: s!.note, rule: s!.rule, startsOn: s!.startsOn, lastOn: s!.lastOn, clientId: s!.clientId, projectId: s!.projectId, stoppedAt: s!.stoppedAt, version: s!.version, createdAt: s!.createdAt, updatedAt: s!.updatedAt }
}

// ── Convert to a task ────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The item becomes a task of a project the person sees (open, not completed): its title, its note as the description,
 * the person (default the owner) and the due date (default the item's day). In one transaction the item is done and
 * points to the task; the task is a normal project task from then on (event, notice to the assignee).
 */
export async function convertItem(actor: Actor, id: string, input: { projectId: string, assigneeId?: string | null, dueDate?: string | null, version: number }, key?: string) {
  requireOwner(actor)
  const db = getDb()
  await requireVisibleProject(actor, input.projectId, db)
  const [p] = await db.select({ status: projects.status }).from(projects).where(eq(projects.id, input.projectId))
  if (p?.status === 'completed' || p?.status === 'archived') fail(409, 'project_closed')
  if (input.assigneeId) await requireInternalUser(db, input.assigneeId)
  const { date: today } = await localNow()
  const task = await onceByKey(actor.userId, key, `quick-items.convert:${id}`, async (tx) => {
    await lockList(tx, actor.userId)
    const r = await ownRow(tx, actor, id)
    if (r.version !== input.version) fail(409, 'stale')
    if (r.status !== 'open') fail(409, 'quick_item_done')
    const [t] = await tx.insert(tasks).values({
      projectId: input.projectId, title: r.title, description: r.note, descriptionFormat: 'plain', assigneeId: input.assigneeId ?? actor.userId, dueDate: input.dueDate !== undefined ? input.dueDate : r.day,
    }).returning()
    await emitEvent(tx, actor, 'task.created', input.projectId, taskEventData(t!))
    await tx.update(quickItems).set({ status: 'done', doneOn: today, doneAt: new Date(), taskId: t!.id, version: sql`${quickItems.version} + 1`, updatedAt: new Date() }).where(eq(quickItems.id, id))
    await checkReached(tx, r.goalId, actor)
    return t!
  })
  if (task.assigneeId && task.assigneeId !== actor.userId) await notifyTaskAssigned(actor, task)
  return getItem(actor, id)
}
