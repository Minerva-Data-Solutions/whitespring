// Hour-bank notices (v0.18.0, hour-bank 05): when a bank's month reaches 80 % and 100 % of its available hours
// (included + carried), its project's owner hears it once per threshold and month. Run by the scheduler; no amounts.
import { and, eq, isNull, or } from 'drizzle-orm'
import { getDb } from '../database'
import { projects, user, workAreas } from '../database/schema'
import { toZoned } from '../../shared/utils/tz'
import { bankLedger } from './hour-bank'
import { notify, recipient } from './notifications'
import { getSettings } from './settings'

export const THRESHOLDS = [80, 100] as const

/** Returns how many notices were created. */
export async function runHourBankNotices(now = new Date()) {
  const db = getDb()
  const { timezone } = await getSettings(db)
  const month = toZoned(now, timezone).date.slice(0, 7)
  const label = new Intl.DateTimeFormat('ca', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
  const banks = await db.select({ id: projects.id, name: projects.name, ownerId: projects.ownerId }).from(projects)
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId)).innerJoin(user, eq(user.id, projects.ownerId))
    .where(and(eq(projects.contractType, 'hour_bank'), eq(workAreas.kind, 'business'), or(isNull(user.banned), eq(user.banned, false))))
  let created = 0
  for (const b of banks) {
    const m = (await bankLedger(db, b.id, month)).at(-1)
    if (!m || m.month !== month) continue
    const available = m.includedSeconds + m.carriedSeconds
    const pct = available > 0 ? (m.usedSeconds / available) * 100 : m.usedSeconds > 0 ? 100 : 0
    const reached = THRESHOLDS.filter(t => pct >= t).at(-1)
    if (!reached || !await recipient(b.ownerId)) continue
    if (await notify(db, { userId: b.ownerId, kind: 'hour_bank_threshold', title: `${b.name}: ${reached} % · ${label}`, resourceType: 'project', resourceId: b.id, path: `/projects/${b.id}?tab=tracking`, dedupeKey: `hour-bank:${b.id}:${month}:${reached}` })) created++
  }
  return created
}
