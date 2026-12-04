// Replanning from Today (v0.31.0). Only blocks change: never a session, never the timer. Each action calls the planning
// API (PATCH with `version`, POST, DELETE, or `/remaining` for a block that has started), keeps its inverse on the undo
// stack, reads Today again and says what happened (with today's conflicts, if any).
import type { TodayBlock, TodayDay } from '~/utils/today'

interface Saved { id: string, version: number, startsAt: string, endsAt: string, taskId: string | null, note: string | null }
export type MoveResult = { ok: true, message: string, focus: string | null } | { ok: false }

export function useTodayMoves(day: Ref<TodayDay | null | undefined>, reload: () => Promise<unknown>) {
  const { t, locale } = useI18n()
  const tz = useTz()
  const toasts = useToasts()
  const undo = useUndoStack()
  const time = (iso: string) => hhmm(toZoned(iso, tz.value).minutes)
  const range = (s: string, e: string) => `${time(s)}–${time(e)}`
  const titleOf = (b: { taskTitle?: string | null }) => b.taskTitle ?? t('common.hidden')
  // «avui» for today; else the day's name (dv. 5/12).
  const when = (iso: string) => {
    const d = toZoned(iso, tz.value).date
    return d === day.value?.today ? '' : formatDay(d, locale.value, day.value?.today, true)
  }
  const api = <T>(url: string, opts: Parameters<typeof $fetch>[1]) => $fetch<T>(url as string, opts as never)
  // The last version of each block we wrote ourselves: an undo after another undo of the same block is not «stale»;
  // anyone else's edit still is (its version is never seen here).
  const known = new Map<string, number>()
  const seen = <T extends Saved | null>(b: T) => { if (b) known.set(b.id, b.version); return b }
  const latest = (id: string, fallback: number) => known.get(id) ?? fallback
  // A block taken off and put back by undo comes back with a new id: older undos follow it there.
  const alias = new Map<string, string>()
  const cur = (id: string) => { let x = id; for (let i = 0; alias.has(x) && i < 50; i++) x = alias.get(x)!; return x }
  const patch = (id: string, body: Record<string, unknown>) => api<Saved>(`/api/v1/planned-blocks/${id}`, { method: 'PATCH', body }).then(seen)
  // Undo deletes only the version it created: someone else's later edit is never lost (409 stale instead).
  const remove = (id: string, version?: number) => api(`/api/v1/planned-blocks/${id}`, { method: 'DELETE', query: version ? { version } : undefined })
  const create = (body: Record<string, unknown>) => api<Saved>('/api/v1/planned-blocks', { method: 'POST', body }).then(seen)
  const remaining = (id: string, body: Record<string, unknown>) => api<{ cut: Saved, moved: Saved | null }>(`/api/v1/planned-blocks/${id}/remaining`, { method: 'POST', body, headers: { 'Idempotency-Key': newKey() } })
    .then((r) => { seen(r.cut); seen(r.moved); return r })

  async function run(fn: () => Promise<{ message: string, focus: string | null, inverse: () => Promise<unknown> }>): Promise<MoveResult> {
    try {
      const r = await fn()
      undo.push({ message: r.message, undo: r.inverse })
      await reload()
      const n = day.value?.conflicts.length ?? 0
      return { ok: true, message: n ? `${r.message} · ${t('today.move.conflictsNow', { n }, n)}` : r.message, focus: r.focus }
    }
    catch (e) {
      if (errorCode(e) === 'stale') toasts.warning(t('today.move.stale'))
      else toasts.error(e)
      await reload()
      return { ok: false }
    }
  }

  /** Move or resize a block that has not started (or reschedule a past one): one PATCH. */
  const move = (b: TodayBlock, startsAt: string, endsAt: string) => run(async () => {
    const saved = await patch(b.id, { version: b.version, startsAt, endsAt })
    const other = when(startsAt)
    const message = other
      ? t('today.move.toDay', { title: titleOf(b), day: other, range: range(startsAt, endsAt) })
      : ms(endsAt) - ms(startsAt) !== ms(b.endsAt) - ms(b.startsAt) && startsAt === b.startsAt
        ? t('today.move.resized', { title: titleOf(b), range: range(startsAt, endsAt) })
        : t('today.move.moved', { title: titleOf(b), range: range(startsAt, endsAt) })
    return { message, focus: other ? null : b.id, inverse: () => patch(cur(b.id), { version: latest(cur(b.id), saved.version), startsAt: b.startsAt, endsAt: b.endsAt }) }
  })

  /** A block that has started: what passed stays and the rest moves (or goes with `drop`). */
  const moveRest = (b: TodayBlock, startsAt: string | null, endsAt: string | null) => run(async () => {
    const res = await remaining(b.id, startsAt && endsAt ? { version: b.version, startsAt, endsAt } : { version: b.version, drop: true })
    const message = res.moved
      ? (when(res.moved.startsAt)
          ? t('today.move.restToDay', { title: titleOf(b), day: when(res.moved.startsAt), range: range(res.moved.startsAt, res.moved.endsAt) })
          : t('today.move.restMoved', { title: titleOf(b), range: range(res.moved.startsAt, res.moved.endsAt) }))
      : t('today.move.restDropped', { title: titleOf(b) })
    return {
      message,
      focus: res.moved && !when(res.moved.startsAt) ? res.moved.id : null,
      // The original comes back first, with its version: if someone changed it, nothing is removed. Only then the moved
      // rest goes (if that fails, both stay: a duplicate to tidy, never a lost plan).
      // If the moved rest was changed since, the original is put back as it was cut (nothing lost, said as stale).
      inverse: async () => {
        const id = cur(b.id)
        const back = await patch(id, { version: latest(id, res.cut.version), endsAt: b.endsAt })
        if (!res.moved) return
        const mid = cur(res.moved.id)
        try { await remove(mid, latest(mid, res.moved.version)) }
        catch (e) {
          await patch(id, { version: back.version, endsAt: res.cut.endsAt }).catch(() => {})
          throw e
        }
      },
    }
  })

  /** Take a block off the day: the task goes back to «To schedule». */
  const unplan = (b: TodayBlock) => run(async () => {
    await remove(b.id, b.version)
    return {
      message: t('today.move.unplanned', { title: titleOf(b) }),
      focus: null,
      inverse: async () => { const n = await create({ taskId: b.taskId, startsAt: b.startsAt, endsAt: b.endsAt, note: b.note ?? null, userId: b.userId }); alias.set(b.id, n.id) },
    }
  })

  /** Plan a task of «To schedule» at [startsAt, endsAt). */
  const schedule = (task: { id: string, title: string }, startsAt: string, endsAt: string) => run(async () => {
    const saved = await create({ taskId: task.id, startsAt, endsAt })
    const other = when(startsAt)
    return {
      message: other ? t('today.move.scheduledDay', { title: task.title, day: other, range: range(startsAt, endsAt) }) : t('today.move.scheduled', { title: task.title, range: range(startsAt, endsAt) }),
      focus: other ? null : saved.id,
      inverse: () => remove(cur(saved.id), latest(cur(saved.id), saved.version)),
    }
  })

  // ---- the day rules both the timeline and the dialog use
  /** The span a block must fit on `date`: today's timeline, or 8:00–19:00 local. */
  const spanOn = (date: string) => (date === day.value?.today
    ? { from: ms(day.value.timeline.from), to: ms(day.value.timeline.to) }
    : { from: fromZoned(date, 8 * 60, tz.value).getTime(), to: fromZoned(date, 19 * 60, tz.value).getTime() })
  /** The next working day after today (no weekend). */
  const nextWorkday = computed(() => {
    let d = addDays(day.value?.today ?? toZoned(new Date(), tz.value).date, 1)
    while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = addDays(d, 1)
    return d
  })
  /** The other blocks and busy time of `date` (today's come with Today; another day is asked for). */
  async function othersOn(date: string, ignoreId?: string | null) {
    const pick = (x: { startsAt: string, endsAt: string }) => ({ startsAt: ms(x.startsAt), endsAt: ms(x.endsAt) })
    if (date === day.value?.today) return [...day.value.timeline.blocks.filter(b => b.id !== ignoreId), ...day.value.timeline.busy].map(pick)
    const from = fromZoned(date, 0, tz.value).toISOString(), to = fromZoned(addDays(date, 1), 0, tz.value).toISOString()
    try {
      const [blocks, busy] = await Promise.all([
        $fetch<{ id: string, startsAt: string, endsAt: string }[]>('/api/v1/planned-blocks', { query: { from, to } }),
        $fetch<{ startsAt: string, endsAt: string }[]>('/api/v1/planned-blocks/busy', { query: { from, to } }),
      ])
      return [...blocks.filter(b => b.id !== ignoreId), ...busy].map(pick)
    }
    catch { return [] } // the preview and the server still say any clash before and after saving
  }
  /** Why [s, e) does not fit `date`'s span, in words (empty when it fits). */
  function problemOn(date: string, s: number, e: number, now: number) {
    const span = spanOn(date)
    const p = spanProblem(s, e, span, date === day.value?.today ? now : 0)
    if (p === 'past') return t('today.move.tooEarly', { at: time(new Date(Math.max(span.from, ceilQuarter(now))).toISOString()) })
    if (p === 'late') return t('today.move.tooLate', { at: time(new Date(span.to).toISOString()) })
    if (p === 'short') return t('today.move.tooShort')
    return ''
  }

  async function undoLast(): Promise<string | null> {
    const r = await undo.undo()
    if (!r) return null
    await reload()
    if (r.ok) return t('today.move.undone', { what: r.message })
    if (r.stale) { toasts.warning(t('today.move.undoStale')); return t('today.move.undoStale') }
    toasts.error(new Error('undo'))
    return null
  }

  return { move, moveRest, unplan, schedule, undo, undoLast, spanOn, nextWorkday, othersOn, problemOn }
}
