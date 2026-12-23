export interface Entry { id: string, taskId: string, taskTitle: string | null, projectId: string | null, projectName: string | null, startedAt: string, endedAt: string | null, durationSeconds: number | null, needsReview: boolean, locked?: boolean, userId: string, note: string | null, billable: boolean, source: string }
interface TimerState { current: Entry | null, last: Entry | null, longRunning: boolean, serverNow: string, hourBank?: { month: string, remainingSeconds: number, overSeconds: number } | null }

const key = newKey

/** Global timer. Elapsed time is drawn from server timestamps (skew-corrected); the server is never pinged per second. */
export function useTimer() {
  const state = useState<TimerState | null>('timer', () => null)
  const skew = useState('timer-skew', () => 0)
  const now = useState('timer-now', () => Date.now())
  const toasts = useToasts()
  const { t } = useI18n()
  const { confirm } = useConfirm()
  const api = useApi()

  function apply(s: TimerState) {
    state.value = s
    skew.value = Date.now() - new Date(s.serverNow).getTime()
  }
  async function refresh() {
    try { apply(await api<TimerState>('/api/v1/timer')) }
    catch (e) { console.error('[timer] refresh failed', e) }
  }
  const elapsed = computed(() => state.value?.current ? (now.value - skew.value - new Date(state.value.current.startedAt).getTime()) / 1000 : 0)

  /** What the server answered to a start or a stop is on screen at once; the whole state (the hour bank…) follows. */
  function answered(change: Partial<TimerState>) {
    now.value = Date.now()
    if (state.value) state.value = { ...state.value, longRunning: false, hourBank: null, ...change }
    void refresh()
  }
  const send = (action: 'start' | 'switch', taskId: string) => $fetch<Entry>(`/api/v1/timer/${action}` as string, { method: 'POST', body: { taskId }, headers: { 'Idempotency-Key': key() } })

  async function start(taskId: string) {
    try {
      answered({ current: await send('start', taskId) })
      return
    }
    catch (e) {
      if (errorCode(e) !== 'timer_running') { toasts.error(e); return refresh() }
      const running = state.value?.current?.taskTitle ?? ''
      if (!await confirm({ title: t('timer.switch'), text: t('timer.switchConfirm', { task: running }), confirmLabel: t('timer.switch') })) return
      try { answered({ current: await send('switch', taskId) }) }
      catch (e2) { toasts.error(e2); await refresh() }
    }
  }
  async function stop() {
    try {
      const res = await $fetch<{ stopped: Entry | null }>('/api/v1/timer/stop', { method: 'POST', headers: { 'Idempotency-Key': key() } })
      if (res.stopped?.needsReview) toasts.warning(t('timer.longRunning'))
      answered({ current: null, last: res.stopped ?? state.value?.last ?? null })
    }
    catch (e) { toasts.error(e); await refresh() }
  }
  /** Completing or cancelling the running task offers to stop the timer; it never stops silently. */
  async function afterStatusChange(taskId: string, status: string) {
    if ((status === 'done' || status === 'cancelled') && state.value?.current?.taskId === taskId && await confirm({ title: t('timer.stop'), text: t('timer.doneStopConfirm'), confirmLabel: t('timer.stop') })) await stop()
  }
  return { state, elapsed, refresh, start, stop, afterStatusChange, tick: () => (now.value = Date.now()) }
}
