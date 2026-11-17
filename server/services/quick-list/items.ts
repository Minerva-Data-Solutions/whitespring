// Quick list (v0.11.0, quick-list-goals 02–03): small things for a day, private to their owner. Only the owner and
// the assistants acting as that person reach them; company agent identities get 403 and anyone else's id answers like
// one that does not exist. Carry-over and «needs a decision» are computed when read, in the installation time zone,
// never by a nightly job. Nothing here is audited: the list is private and nothing in it is outward.
import { and, asc, desc, eq, gte, lte, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, projects, quickItems } from '../../database/schema'
import { addDays } from '../../../shared/utils/tz'
import { requirePerson, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { renderMarkdown } from '../markdown'
import { localNow } from '../pipeline/next-steps'
import { requireVisibleProject } from '../projects'

/** Days an open item may carry over before it waits for a decision (quick-list-goals 03). */
export const DECIDE_AFTER_DAYS = 5
/** Days after today shown on Today, folded (quick-list-goals 03). */
export const DAYS_AHEAD = 7

export interface ItemInput { title: string, note?: string | null, day?: string | null, clientId?: string | null, projectId?: string | null }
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
  version: quickItems.version, createdAt: quickItems.createdAt, updatedAt: quickItems.updatedAt,
}).from(quickItems)
  .leftJoin(clientAccounts, eq(clientAccounts.id, quickItems.clientId))
  .leftJoin(projects, and(eq(projects.id, quickItems.projectId), projectVisible(actor)))

type Row = Awaited<ReturnType<ReturnType<typeof select>['where']>>[number]

function view(r: Row, today: string) {
  const carried = r.status === 'open' && r.day && r.day < today ? daysBetween(r.day, today) : 0
  return {
    id: r.id, title: r.title, note: r.note, noteHtml: r.note ? renderMarkdown(r.note) : null, day: r.day, plannedOn: r.plannedOn,
    status: r.status, doneOn: r.doneOn, doneAt: r.doneAt, carriedDays: carried,
    client: r.clientId && r.clientName ? { id: r.clientId, name: r.clientName } : null,
    project: r.projectId && r.projectName ? { id: r.projectId, name: r.projectName } : null,
    version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
  }
}
export type QuickItem = ReturnType<typeof view>

const order = [sql`${quickItems.status} = 'done'`, asc(quickItems.position), asc(quickItems.createdAt)]

/**
 * Today's view: today (with what carried over and what was done today, struck through at the end), the next 7 days,
 * later days, items with no day, and the ones carried 5 days or more, which wait for a decision.
 */
export async function getQuickList(actor: Actor) {
  requireOwner(actor)
  const { date: today } = await localNow()
  const horizon = addDays(today, DAYS_AHEAD)
  const rows = await select(getDb(), actor).where(and(
    eq(quickItems.ownerId, actor.userId),
    or(eq(quickItems.status, 'open'), eq(quickItems.doneOn, today), and(gte(quickItems.day, today), lte(quickItems.day, horizon))),
  )).orderBy(...order)
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => ({ day: addDays(today, i), items: [] as QuickItem[] }))
  const out = { today, decide: [] as QuickItem[], days, later: [] as QuickItem[], noDay: [] as QuickItem[] }
  for (const r of rows) {
    const it = view(r, today)
    if (it.status === 'open' && it.carriedDays >= DECIDE_AFTER_DAYS) out.decide.push(it)
    else if (!it.day) (it.status === 'done' ? days[0]!.items : out.noDay).push(it)
    else if (it.day <= today) days[0]!.items.push(it)
    else if (it.day <= horizon) days[daysBetween(today, it.day)]!.items.push(it)
    else out.later.push(it)
  }
  return out
}

export interface DoneFilter { from?: string, to?: string, limit?: number }

/** The «Done» history, newest first, filterable by the day it was done. */
export async function listDone(actor: Actor, f: DoneFilter = {}) {
  requireOwner(actor)
  const { date: today } = await localNow()
  const rows = await select(getDb(), actor).where(and(
    eq(quickItems.ownerId, actor.userId), eq(quickItems.status, 'done'),
    f.from ? gte(quickItems.doneOn, f.from) : undefined, f.to ? lte(quickItems.doneOn, f.to) : undefined,
  )).orderBy(desc(quickItems.doneOn), desc(quickItems.doneAt)).limit(Math.min(f.limit ?? 200, 500))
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

async function checkLinks(actor: Actor, db: DbOrTx, input: { clientId?: string | null, projectId?: string | null }) {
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
    const [row] = await tx.insert(quickItems).values({
      ownerId: actor.userId, title: input.title.trim(), note: input.note?.trim() || null, day: input.day ?? null, plannedOn: input.day ?? null,
      position: await nextPosition(tx, actor.userId), clientId: input.clientId ?? null, projectId: input.projectId ?? null,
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
      version: sql`${quickItems.version} + 1`, updatedAt: new Date(),
    }).where(eq(quickItems.id, id))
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
    await tx.update(quickItems).set({ status: 'done', doneOn: today, doneAt: new Date(), version: sql`${quickItems.version} + 1`, updatedAt: new Date() }).where(eq(quickItems.id, id))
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
    await tx.update(quickItems).set({ status: 'open', doneOn: null, doneAt: null, position: await nextPosition(tx, actor.userId), version: sql`${quickItems.version} + 1`, updatedAt: new Date() }).where(eq(quickItems.id, id))
  })
  return getItem(actor, id)
}

/** Deleted for real (quick-list-goals 02): nothing of it is kept. */
export async function deleteItem(actor: Actor, id: string) {
  requireOwner(actor)
  await getDb().transaction(async (tx) => {
    await ownRow(tx, actor, id)
    await tx.delete(quickItems).where(eq(quickItems.id, id))
  })
  return { ok: true as const }
}
