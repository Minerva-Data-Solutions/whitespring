// The level of a project and its two readings (project-health spec): the person's (with their permissions; what they
// may not see is absent, not «hidden») and the team's (no economics: what is stored, notified and triggers rules).
// Acknowledgements are honoured here: an active one stops its signal counting until it expires or the signal worsens.
import { and, eq, isNull, sql } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { projectHealthAcks, user } from '../../database/schema'
import type { HealthLevel, HealthSignal, SignalLevel, StoredSignal } from '../../database/schema/health'
import { ackKeys, evaluateSignals, itemKey, type Facts, type FinanceFacts, type Progress, type SignalItem, type SignalResult, type SignalState } from './signals'
import type { HealthThresholds } from './thresholds'

/** How many elements of a signal a reading shows; `value` keeps the full count. */
export const ITEMS_SHOWN = 20

export interface Acknowledgement { id: string, reason: string | null, hasNote: boolean, until: string, createdBy: string, createdByName: string, createdAt: Date }
export interface Signal extends Omit<SignalResult, 'state'> { state: SignalState, acknowledgement: Acknowledgement | null }
export interface Reading { level: HealthLevel | null, progress: Progress | null, notEvaluable: number, signals: Signal[] }

const RANK: Record<HealthLevel, number> = { on_track: 0, not_evaluable: 0, at_risk: 1, off_track: 2 }
export const rankOf = (l: HealthLevel | null | undefined) => (l ? RANK[l] : 0)
const SIGNAL_RANK: Record<SignalLevel, number> = { at_risk: 1, off_track: 2 }

/** The portfolio's order (project-health spec): off track, at risk, not evaluable, on track. */
export const PORTFOLIO_ORDER: Record<HealthLevel, number> = { off_track: 0, at_risk: 1, not_evaluable: 2, on_track: 3 }

/** Statuses with a health; `completed` and `archived` have none. */
export const HEALTH_STATUSES = ['draft', 'active', 'on_hold'] as const

/** Level rules (project-health 03): paused or draft → not evaluable; a serious counting signal → off track; any → at risk. */
export function levelOf(status: string, signals: Pick<Signal, 'state' | 'level'>[]): HealthLevel | null {
  if (!(HEALTH_STATUSES as readonly string[]).includes(status)) return null
  if (status !== 'active') return 'not_evaluable'
  const counting = signals.filter(s => s.state === 'active')
  if (counting.some(s => s.level === 'off_track')) return 'off_track'
  if (counting.length) return 'at_risk'
  if (signals.every(s => s.state === 'not_evaluable')) return 'not_evaluable'
  return 'on_track'
}

type AckRow = typeof projectHealthAcks.$inferSelect & { createdByName: string }

export async function activeAcks(db: DbOrTx, projectId: string): Promise<AckRow[]> {
  const rows = await db.select({ ack: projectHealthAcks, name: user.name }).from(projectHealthAcks).innerJoin(user, eq(user.id, projectHealthAcks.createdBy))
    .where(and(eq(projectHealthAcks.projectId, projectId), isNull(projectHealthAcks.endedAt)))
  return rows.map(r => ({ ...r.ack, createdByName: r.name }))
}

/**
 * Has the signal worsened against what was acknowledged: a higher level, an element (or session without a cost) that was
 * not there, or another basis (an acknowledgement of the budget by amount never silences the one by minutes).
 */
export function worsenedSince(s: Pick<SignalResult, 'code' | 'level' | 'items' | 'basis'>, ack: { levelAt: SignalLevel, itemsAt: string[] }, finance: FinanceFacts | null = null) {
  if (s.level && SIGNAL_RANK[s.level] > SIGNAL_RANK[ack.levelAt]) return true
  const known = new Set(ack.itemsAt)
  const keys = ackKeys(s, finance)
  if (keys.some(k => !known.has(k))) return true
  const basis = (k: string) => k.startsWith('basis:')
  return ack.itemsAt.some(basis) !== keys.some(basis)
}

/**
 * Applies the active acknowledgements: expired ones (`until` reached) and those whose signal worsened end here, with
 * their reason (B5); the others turn their active signal into `acknowledged`. Returns the signals and the ids ended.
 */
export function applyAcks(signals: SignalResult[], acks: AckRow[], today: string, finance: FinanceFacts | null = null) {
  const ended: { id: string, reason: 'expired' | 'worsened' }[] = []
  const out: Signal[] = signals.map(s => ({ ...s, acknowledgement: null }))
  for (const a of acks) {
    if (a.until <= today) { ended.push({ id: a.id, reason: 'expired' }); continue }
    const s = out.find(x => x.code === a.signal)
    if (!s || s.state !== 'active') continue
    if (worsenedSince(s, a, finance)) { ended.push({ id: a.id, reason: 'worsened' }); continue }
    s.state = 'acknowledged'
    s.acknowledgement = { id: a.id, reason: a.reason, hasNote: !!a.reason, until: a.until, createdBy: a.createdBy, createdByName: a.createdByName, createdAt: a.createdAt }
  }
  return { signals: out, ended }
}

/** Ends acknowledgements (once: an already ended one is left as it is). */
export async function endAcks(db: DbOrTx, ended: { id: string, reason: 'expired' | 'worsened' }[]) {
  for (const e of ended) {
    await db.update(projectHealthAcks).set({ endedAt: sql`now()`, endReason: e.reason })
      .where(and(eq(projectHealthAcks.id, e.id), isNull(projectHealthAcks.endedAt)))
  }
}

/** One reading from the facts: the signals with the acknowledgements applied, and the level. */
export function reading(f: Facts, t: HealthThresholds, finance: FinanceFacts | null, acks: AckRow[]) {
  const { signals, ended } = applyAcks(evaluateSignals(f, t, finance), acks, f.today, finance)
  const level = levelOf(f.project.status, signals)
  const r: Reading = {
    level, progress: f.progress, notEvaluable: signals.filter(s => s.state === 'not_evaluable').length,
    signals: signals.map(s => ({ ...s, items: s.items.slice(0, ITEMS_SHOWN) })),
  }
  return { reading: r, full: signals, ended }
}

/** What the team reading keeps: each counting signal with its level and every element. */
export function storedSignals(signals: Signal[]): StoredSignal[] {
  return signals.filter(s => s.state === 'active').map(s => ({ code: s.code, level: s.level!, items: s.items.map(itemKey).sort() }))
}

/** Worse than before (project-health spec): the level goes up, or a counting signal is new, more serious or has a new element. */
export function worsened(before: { level: HealthLevel, signals: StoredSignal[] }, after: { level: HealthLevel, signals: StoredSignal[] }) {
  if (rankOf(after.level) > rankOf(before.level)) return true
  return after.signals.some((s) => {
    const prev = before.signals.find(p => p.code === s.code)
    if (!prev) return true
    if (SIGNAL_RANK[s.level] > SIGNAL_RANK[prev.level]) return true
    const known = new Set(prev.items)
    return s.items.some(i => !known.has(i))
  })
}

export type { HealthSignal, SignalItem }
