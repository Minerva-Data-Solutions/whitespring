// Project health in words (v0.30.0): presentation only. The server decides the level and each signal's state, value and
// threshold (GET /projects/{id}/health and /projects/health); this turns them into Catalan and links each signal to the
// place where it is solved.
export type HealthLevel = 'on_track' | 'at_risk' | 'off_track' | 'not_evaluable'
export type HealthCode = 'budget_ahead' | 'milestone_overdue' | 'project_due' | 'inactive' | 'requests_unanswered' | 'tasks_blocked' | 'hour_bank_exhausted' | 'cost_incomplete' | 'hours_budget'
export interface HealthItem { type: 'milestone' | 'request' | 'task', id: string, title: string, dueDate?: string, since?: string }
export interface HealthSignalView {
  code: HealthCode, state: 'active' | 'ok' | 'not_evaluable' | 'acknowledged', level: 'at_risk' | 'off_track' | null
  reason: string | null, since: string | null, value: string | null, threshold: string | null, basis: 'minutes' | 'amount' | null
  items?: HealthItem[]
  acknowledgement: { id: string, reason: string | null, hasNote: boolean, until: string, createdBy: string, createdByName: string, createdAt: string } | null
}
export interface ProjectHealthView {
  projectId: string, name: string, ownerId: string, level: HealthLevel | null, since: string | null
  progress: { doneMinutes: number, totalMinutes: number, unestimatedTasks: number } | null
  notEvaluable: number, signals: HealthSignalView[]
}

/** Where each signal is solved, as a tab of the project. */
const SOLVE: Record<HealthCode, Record<string, string>> = {
  budget_ahead: { tab: 'tracking' }, milestone_overdue: { tab: 'milestones' }, project_due: { tab: 'settings' }, inactive: { tab: 'tasks' },
  requests_unanswered: { tab: 'requests' }, tasks_blocked: { tab: 'tasks', status: 'blocked' }, hour_bank_exhausted: { tab: 'tracking' }, cost_incomplete: { tab: 'tracking', sessions: 'unvalued' }, hours_budget: { tab: 'tracking' },
}

export function useHealth() {
  const { t, locale } = useI18n()
  const tz = useTz()
  const civil = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : toZoned(v, tz.value).date)
  const long = (v: string) => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${v}T00:00:00Z`))
  /** «Des del 3 de desembre» / «Fins a l'11 de desembre»: days 1 and 11 take an apostrophe. */
  const dated = (base: 'since' | 'until', v: string) => {
    const d = civil(v)
    return t(/^(1|11)$/.test(String(Number(d.slice(8)))) ? `common.dateRange.${base}Elided` : `common.dateRange.${base}`, { date: long(d) })
  }
  const signalName = (code: HealthCode) => t(`health.signal.${code}`)
  /** The server's decimal strings («102.5») as people write them here («102,5»). */
  const num = (v: string | null) => (v == null ? v : Number.isFinite(Number(v)) ? new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(Number(v)) : v)
  /** The value against its threshold, in words; or why it cannot be judged. */
  function detail(s: HealthSignalView) {
    if (s.state === 'not_evaluable') return t(`health.reason.${s.reason ?? 'no_progress'}`)
    const n = Number(s.value ?? 0)
    switch (s.code) {
      case 'budget_ahead': return t(s.basis === 'amount' ? 'health.detail.budget_ahead_amount' : 'health.detail.budget_ahead_minutes', { value: num(s.value), threshold: num(s.threshold) })
      case 'project_due': return n < 0 ? t('health.detail.project_due_past', { n: -n }) : n === 0 ? t('health.detail.project_due_today') : t('health.detail.project_due_left', { n, threshold: s.threshold })
      case 'inactive': return t('health.detail.inactive', { value: s.value, threshold: s.threshold })
      case 'hours_budget': return t('health.detail.hours_budget', { value: num(s.value), warn: num(s.threshold), limit: 100 })
      case 'hour_bank_exhausted': return s.value == null ? t('health.detail.hour_bank_exhausted_none') : t('health.detail.hour_bank_exhausted', { value: num(s.value) })
      default: return t(`health.detail.${s.code}`, { n, threshold: s.threshold }, n)
    }
  }
  /** `detail` for a column: the value without the formula (the project's «Salut» card and the `title` keep the long one). */
  function short(s: HealthSignalView) {
    if (s.state !== 'active' && s.state !== 'acknowledged') return detail(s)
    const n = Number(s.value ?? 0)
    if (s.code === 'budget_ahead') return t(s.basis === 'amount' ? 'health.short.budget_ahead_amount' : 'health.short.budget_ahead_minutes', { value: num(s.value), threshold: num(s.threshold) })
    if (s.code === 'project_due' && n > 0) return t('health.short.project_due_left', { n })
    if (s.code === 'inactive') return t('health.short.inactive', { value: s.value })
    if (s.code === 'hours_budget') return t('health.short.hours_budget', { value: num(s.value) })
    return detail(s)
  }
  const solveLink = (projectId: string, code: HealthCode) => ({ path: `/projects/${projectId}`, query: SOLVE[code] })
  const progressPct = (p: { doneMinutes: number, totalMinutes: number }) => `${Math.round((p.doneMinutes / p.totalMinutes) * 100)} %`
  return { signalName, detail, short, solveLink, dated, progressPct, longDate: (v: string) => long(civil(v)) }
}
