// iCalendar output (RFC 5545). A download is a portable file; the feed is a subscription refreshed by the receiving
// provider. Neither is synchronisation. No financial data, no notes, own data only.
import { and, eq, isNull } from 'drizzle-orm'
import { getDb } from '../database'
import { calendarFeeds } from '../database/schema'
import { loadActor, type Actor } from './access/actor'
import { audit } from './audit'
import { notFound } from './errors'
import { listBlocks } from './planning'
import { listEntries } from './time'
import { hashToken, newToken } from './tokens'

const DAY = 86_400_000

function esc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Fold lines at 75 octets as RFC 5545 §3.1 requires (continuation lines start with a space). */
function fold(line: string) {
  const bytes = Buffer.from(line, 'utf8')
  if (bytes.length <= 75) return line
  const out: string[] = []
  let cur = ''
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch, 'utf8') > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ''
    }
    cur += ch
  }
  out.push(cur)
  return out.join('\r\n ')
}

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

interface Ev { uid: string, start: Date, end: Date, summary: string, description: string, updated?: Date }

export function toIcs(name: string, events: Ev[]) {
  const now = utc(new Date())
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Whitespring//Whitespring//CA', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`]
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${now}`, `DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`,
      `SUMMARY:${esc(e.summary)}`, `DESCRIPTION:${esc(e.description)}`, ...(e.updated ? [`LAST-MODIFIED:${utc(e.updated)}`] : []), 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(fold).join('\r\n')}\r\n`
}

async function blockEvents(actor: Actor, from: Date, to: Date) {
  const blocks = await listBlocks(actor, { from, to })
  return blocks.map(b => ({ uid: `block-${b.id}@whitespring`, start: b.startsAt, end: b.endsAt, summary: b.taskTitle ?? '—', description: b.projectName ?? '' }))
}

export async function plannedBlocksIcs(actor: Actor, from = new Date(Date.now() - 30 * DAY), to = new Date(Date.now() + 90 * DAY)) {
  return toIcs('Whitespring · planificació', await blockEvents(actor, from, to))
}

/** Real sessions: separate file, own closed sessions only. Never mixed with planning. */
export async function timeEntriesIcs(actor: Actor, from = new Date(Date.now() - 90 * DAY), to = new Date()) {
  const entries = (await listEntries(actor, { from, to, limit: 'all' })).filter(e => e.endedAt)
  return toIcs('Whitespring · temps real', entries.map(e => ({
    uid: `time-${e.id}@whitespring`, start: e.startedAt, end: e.endedAt!, summary: e.taskTitle ?? '—', description: e.projectName ?? '',
  })))
}

/** New feed token (revokes the previous one). The URL is a read credential: shown once, stored only as a hash. */
export async function rotateFeed(actor: Actor) {
  const { token, tokenHash } = newToken()
  await getDb().transaction(async (tx) => {
    await tx.update(calendarFeeds).set({ revokedAt: new Date() }).where(and(eq(calendarFeeds.userId, actor.userId), isNull(calendarFeeds.revokedAt)))
    await tx.insert(calendarFeeds).values({ userId: actor.userId, tokenHash })
    await audit(tx, actor.userId, 'calendar_feed.rotate', 'user', actor.userId)
  })
  return { token }
}

export async function revokeFeed(actor: Actor) {
  await getDb().update(calendarFeeds).set({ revokedAt: new Date() }).where(and(eq(calendarFeeds.userId, actor.userId), isNull(calendarFeeds.revokedAt)))
  await audit(getDb(), actor.userId, 'calendar_feed.revoke', 'user', actor.userId)
}

export async function feedStatus(actor: Actor) {
  const [f] = await getDb().select({ createdAt: calendarFeeds.createdAt }).from(calendarFeeds)
    .where(and(eq(calendarFeeds.userId, actor.userId), isNull(calendarFeeds.revokedAt)))
  return { active: !!f, createdAt: f?.createdAt ?? null }
}

/** Public feed: own planned blocks from −14 to +60 days. Unknown, revoked or deactivated → the same 404. */
export async function feedIcs(token: string) {
  const [f] = await getDb().select({ userId: calendarFeeds.userId }).from(calendarFeeds)
    .where(and(eq(calendarFeeds.tokenHash, hashToken(token)), isNull(calendarFeeds.revokedAt)))
  if (!f) notFound()
  const actor = await loadActor(f!.userId).catch(() => notFound())
  return toIcs('Whitespring · planificació', await blockEvents(actor, new Date(Date.now() - 14 * DAY), new Date(Date.now() + 60 * DAY)))
}
