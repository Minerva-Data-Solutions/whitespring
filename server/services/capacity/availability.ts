// What people can work (v0.19.0, capacity 02): weekly schedules (the company's and a person's own, from a date on),
// the company's holidays and absences («not available», no type, no approval). Any internal user may read them (the
// capacity is the whole team's); the company's schedule and holidays are the admin's; a person keeps their own
// schedule and absences, and the admin anyone's. An absence's note is its person's only — the admin does not read it.
import { and, asc, eq, gte, isNull, lte, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { absences, holidays, user, workSchedules } from '../../database/schema'
import { requireInternal, requireInternalUser, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound, pgCode } from '../errors'
import { onceByKey } from '../idempotency'

/** A real civil date (`2026-02-30` is not one, although `Date.parse` takes it). */
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s

/** The admin manages anyone's; a person only their own. */
function requireSelfOrAdmin(actor: Actor, userId: string) {
  requireInternal(actor)
  if (actor.role !== 'admin' && actor.userId !== userId) fail(403, 'forbidden')
}

// ---- schedules ------------------------------------------------------------------------------------------------

const scheduleView = { id: workSchedules.id, userId: workSchedules.userId, validFrom: workSchedules.validFrom, minutes: workSchedules.minutes, version: workSchedules.version }

/** GET /work-schedules: the company's (no `userId`) or a person's, oldest first. */
export async function listSchedules(actor: Actor, userId?: string) {
  requireInternal(actor)
  return getDb().select(scheduleView).from(workSchedules)
    .where(userId ? eq(workSchedules.userId, userId) : isNull(workSchedules.userId)).orderBy(asc(workSchedules.validFrom))
}

export interface ScheduleInput { userId?: string | null, validFrom: string, minutes: number[], version?: number }

/**
 * PUT /work-schedules: a schedule from a date on. Replacing the row of a date that already has one needs that row's
 * `version` (409 `stale` otherwise): two people editing the same schedule never overwrite each other silently.
 */
export async function setSchedule(actor: Actor, input: ScheduleInput) {
  const userId = input.userId ?? null
  if (userId) requireSelfOrAdmin(actor, userId)
  else if (actor.role !== 'admin') fail(403, 'forbidden')
  if (input.minutes.length !== 7 || input.minutes.some(m => !Number.isInteger(m) || m < 0 || m > 1440)) fail(400, 'invalid_schedule')
  return getDb().transaction(async (tx) => {
    if (userId) await requireInternalUser(tx, userId, { personOnly: true })
    const [current] = await tx.select({ id: workSchedules.id, version: workSchedules.version }).from(workSchedules)
      .where(and(userId ? eq(workSchedules.userId, userId) : isNull(workSchedules.userId), eq(workSchedules.validFrom, input.validFrom))).for('update')
    if (current && current.version !== input.version) fail(409, 'stale')
    let row
    try {
      ;[row] = current
        ? await tx.update(workSchedules).set({ minutes: input.minutes, createdBy: actor.userId, version: sql`${workSchedules.version} + 1`, updatedAt: new Date() }).where(eq(workSchedules.id, current.id)).returning(scheduleView)
        : await tx.insert(workSchedules).values({ userId, validFrom: input.validFrom, minutes: input.minutes, createdBy: actor.userId }).returning(scheduleView)
    }
    catch (err) {
      if (pgCode(err) === '23505') fail(409, 'stale') // someone created that date's row meanwhile
      throw err
    }
    await audit(tx, actor, 'work_schedule.set', userId ? 'user' : 'installation', userId ?? 'company', { validFrom: input.validFrom, minutes: input.minutes })
    return row!
  })
}

export async function deleteSchedule(actor: Actor, id: string) {
  return getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(workSchedules).where(eq(workSchedules.id, id))
    if (!row) notFound()
    if (row!.userId) requireSelfOrAdmin(actor, row!.userId)
    else if (actor.role !== 'admin') fail(403, 'forbidden')
    await tx.delete(workSchedules).where(eq(workSchedules.id, id))
    await audit(tx, actor, 'work_schedule.delete', row!.userId ? 'user' : 'installation', row!.userId ?? 'company', { validFrom: row!.validFrom })
    return { ok: true as const }
  })
}

// ---- holidays -------------------------------------------------------------------------------------------------

const holidayView = { id: holidays.id, date: holidays.date, name: holidays.name }

export async function listHolidays(actor: Actor, f: { from?: string, to?: string } = {}) {
  requireInternal(actor)
  return getDb().select(holidayView).from(holidays)
    .where(and(f.from ? gte(holidays.date, f.from) : undefined, f.to ? lte(holidays.date, f.to) : undefined)).orderBy(asc(holidays.date))
}

export async function addHoliday(actor: Actor, input: { date: string, name: string }, db: DbOrTx = getDb()) {
  if (actor.role !== 'admin') fail(403, 'forbidden')
  try {
    const [row] = await db.insert(holidays).values({ date: input.date, name: input.name.trim(), createdBy: actor.userId }).returning(holidayView)
    await audit(db, actor, 'holiday.create', 'installation', 'company', { date: row!.date, name: row!.name })
    return row!
  }
  catch (err) {
    if (pgCode(err) === '23505') fail(409, 'holiday_exists')
    throw err
  }
}

export async function deleteHoliday(actor: Actor, id: string) {
  if (actor.role !== 'admin') fail(403, 'forbidden')
  return getDb().transaction(async (tx) => {
    const [row] = await tx.delete(holidays).where(eq(holidays.id, id)).returning(holidayView)
    if (!row) notFound()
    await audit(tx, actor, 'holiday.delete', 'installation', 'company', { date: row!.date, name: row!.name })
    return { ok: true as const }
  })
}

/** POST /holidays/import: `date,name` per line (a header line is skipped); an existing date gets the new name. */
export async function importHolidays(actor: Actor, csv: string) {
  if (actor.role !== 'admin') fail(403, 'forbidden')
  const rows: { date: string, name: string }[] = []
  const errors: { line: number, reason: string }[] = []
  csv.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim()
    if (!line || (i === 0 && /^date\s*[,;]/i.test(line))) return
    const [date, ...rest] = line.split(/[,;]/)
    const name = rest.join(',').trim().replace(/^"|"$/g, '')
    if (!date || !isDate(date.trim())) errors.push({ line: i + 1, reason: 'invalid_date' })
    else if (!name) errors.push({ line: i + 1, reason: 'missing_name' })
    else rows.push({ date: date.trim(), name: name.slice(0, 200) })
  })
  if (errors.length) fail(400, 'invalid_csv', { errors })
  return getDb().transaction(async (tx) => {
    for (const r of rows) {
      await tx.insert(holidays).values({ ...r, createdBy: actor.userId }).onConflictDoUpdate({ target: holidays.date, set: { name: r.name, updatedAt: new Date() } })
    }
    await audit(tx, actor, 'holiday.import', 'installation', 'company', { count: rows.length })
    return { imported: rows.length }
  })
}

// ---- absences -------------------------------------------------------------------------------------------------

const absenceColumns = {
  id: absences.id, userId: absences.userId, userName: user.name, startsOn: absences.startsOn, endsOn: absences.endsOn,
  minutesPerDay: absences.minutesPerDay, note: absences.note, version: absences.version,
}
type AbsenceRow = { id: string, userId: string, userName: string, startsOn: string, endsOn: string, minutesPerDay: number | null, note: string | null, version: number }
/** The note only for its person. */
const absenceFor = (actor: Actor) => ({ note, ...a }: AbsenceRow) => ({ ...a, ...(a.userId === actor.userId ? { note } : {}) })

/** GET /absences: anyone's (overlapping [from, to]), without others' notes. */
export async function listAbsences(actor: Actor, f: { userId?: string, from?: string, to?: string } = {}) {
  requireInternal(actor)
  const rows = await getDb().select(absenceColumns).from(absences).innerJoin(user, eq(user.id, absences.userId))
    .where(and(f.userId ? eq(absences.userId, f.userId) : undefined, f.from ? gte(absences.endsOn, f.from) : undefined, f.to ? lte(absences.startsOn, f.to) : undefined))
    .orderBy(asc(absences.startsOn), asc(user.name))
  return rows.map(absenceFor(actor))
}

export interface AbsenceInput { userId?: string, startsOn: string, endsOn: string, minutesPerDay?: number | null, note?: string | null }

function checkInterval(a: { startsOn: string, endsOn: string, minutesPerDay?: number | null }) {
  if (a.endsOn < a.startsOn) fail(400, 'invalid_interval')
  if (a.minutesPerDay != null && (a.minutesPerDay < 1 || a.minutesPerDay > 1440)) fail(400, 'invalid_interval')
}

export async function createAbsence(actor: Actor, input: AbsenceInput, key?: string) {
  const userId = input.userId ?? actor.userId
  requireSelfOrAdmin(actor, userId)
  checkInterval(input)
  return onceByKey(actor.userId, key, 'absences.create', async (tx) => {
    await requireInternalUser(tx, userId, { personOnly: true })
    const [row] = await tx.insert(absences).values({
      userId, startsOn: input.startsOn, endsOn: input.endsOn, minutesPerDay: input.minutesPerDay ?? null, note: input.note?.trim() || null, createdBy: actor.userId,
    }).returning({ id: absences.id })
    await audit(tx, actor, 'absence.create', 'user', userId, { startsOn: input.startsOn, endsOn: input.endsOn, minutesPerDay: input.minutesPerDay ?? null })
    return one(tx, actor, row!.id)
  })
}

async function one(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db.select(absenceColumns).from(absences).innerJoin(user, eq(user.id, absences.userId)).where(eq(absences.id, id))
  return absenceFor(actor)(row!)
}

export async function updateAbsence(actor: Actor, id: string, patch: Partial<Omit<AbsenceInput, 'userId'>> & { version: number }) {
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(absences).where(eq(absences.id, id)).for('update')
    if (!cur) notFound()
    requireSelfOrAdmin(actor, cur!.userId)
    if (cur!.version !== patch.version) fail(409, 'stale')
    const next = { startsOn: patch.startsOn ?? cur!.startsOn, endsOn: patch.endsOn ?? cur!.endsOn, minutesPerDay: patch.minutesPerDay === undefined ? cur!.minutesPerDay : patch.minutesPerDay }
    checkInterval(next)
    // Only its person may change the note (nobody else reads it).
    const note = patch.note !== undefined && cur!.userId === actor.userId ? (patch.note?.trim() || null) : cur!.note
    await tx.update(absences).set({ ...next, note, version: sql`${absences.version} + 1`, updatedAt: new Date() }).where(eq(absences.id, id))
    await audit(tx, actor, 'absence.update', 'user', cur!.userId, { before: { startsOn: cur!.startsOn, endsOn: cur!.endsOn, minutesPerDay: cur!.minutesPerDay }, after: next })
    return one(tx, actor, id)
  })
}

export async function deleteAbsence(actor: Actor, id: string) {
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(absences).where(eq(absences.id, id))
    if (!cur) notFound()
    requireSelfOrAdmin(actor, cur!.userId)
    await tx.delete(absences).where(eq(absences.id, id))
    await audit(tx, actor, 'absence.delete', 'user', cur!.userId, { startsOn: cur!.startsOn, endsOn: cur!.endsOn })
    return { ok: true as const }
  })
}
