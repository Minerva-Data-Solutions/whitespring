// What the accounting home asks for (accounting-treasury OR-5b, split out of AccountingDashboard): the company, the
// period (a preset or an interval of months), the currency and the basis, and the answer of GET /accounting/dashboard.
//
// The basis and the period are remembered per browser (`accounting.home`), the company too (`accounting.homeEntity`);
// all of it is also in the address (`period`, `from`, `to`, `basis`, `legalEntityId`, `currency`, only what is not the
// default), and an address wins over what was remembered. An interval being edited, or longer than 36 months, never
// asks: the last valid question stays. A remembered company that is gone (or an old link: 404) falls back to the
// server's default one. Call it once, synchronously, from the component that owns the page.
import { DASHBOARD_MAX_MONTHS, DASHBOARD_PERIODS, monthChoices, periodMonths, type Dashboard, type DashboardBasis, type DashboardPeriod } from '~/utils/dashboard'

const monthOf = (v: unknown): v is string => typeof v === 'string' && isMonth(v)

export function useDashboardQuery() {
  const route = useRoute()
  const tz = useTz()

  const prefs = usePersistedRef<{ basis: DashboardBasis, period: DashboardPeriod, from: string, to: string }>('accounting.home', { basis: 'accrual', period: 'thisYear', from: '', to: '' })
  const entityPref = usePersistedRef('accounting.homeEntity', '')
  const currency = ref('')
  useLinkFilters(() => {
    const q = route.query
    const next = { ...prefs.value }
    if (q.basis === 'accrual' || q.basis === 'cash') next.basis = q.basis
    if (DASHBOARD_PERIODS.includes(q.period as DashboardPeriod) && q.period !== 'custom') next.period = q.period as DashboardPeriod
    if (monthOf(q.from) && monthOf(q.to)) Object.assign(next, { period: 'custom', from: q.from, to: q.to })
    prefs.value = next
    if (typeof q.legalEntityId === 'string') entityPref.value = q.legalEntityId
    if (typeof q.currency === 'string' && /^[A-Z]{3}$/.test(q.currency)) currency.value = q.currency
  })
  // An older stored value may lack a field or carry an unknown one.
  if (!DASHBOARD_PERIODS.includes(prefs.value.period)) prefs.value.period = 'thisYear'
  if (prefs.value.basis !== 'cash') prefs.value.basis = 'accrual'

  const today = computed(() => todayInTz(tz.value))
  const range = computed(() => (prefs.value.period === 'custom' ? { from: prefs.value.from, to: prefs.value.to } : periodMonths(prefs.value.period, today.value)))
  const rangeOk = computed(() => {
    const { from, to } = range.value
    if (!isMonth(from) || !isMonth(to)) return false
    const n = monthCount(from, to)
    return n >= 1 && n <= DASHBOARD_MAX_MONTHS
  })
  const period = computed({
    get: () => prefs.value.period,
    // Choosing «Interval» starts from the months on screen.
    set: (p: DashboardPeriod) => { prefs.value = p === 'custom' ? { ...prefs.value, period: p, ...range.value } : { ...prefs.value, period: p } },
  })
  const basis = computed({ get: () => prefs.value.basis, set: (b: DashboardBasis) => { prefs.value = { ...prefs.value, basis: b } } })
  const months = computed(() => monthChoices(today.value, 6, [prefs.value.from, prefs.value.to]))

  const buildQuery = () => ({
    ...(entityPref.value ? { legalEntityId: entityPref.value } : {}),
    from: range.value.from, to: range.value.to, basis: prefs.value.basis,
    ...(currency.value ? { currency: currency.value } : {}),
  })
  // The last valid question: an interval being edited (or too long) never asks.
  const asked = ref(buildQuery())
  watch([range, () => prefs.value.basis, entityPref, currency], () => { if (rangeOk.value) asked.value = buildQuery() })

  // Lazy, and not awaited: the page shows its skeleton at once (the server still renders the answer).
  const answer = useFetch<Dashboard>('/api/v1/accounting/dashboard', { query: asked, lazy: true })
  const companies = useFetch<{ id: string, name: string, active: boolean }[]>('/api/v1/legal-entities', { default: () => [], lazy: true })
  const { data, error, status, refresh } = answer
  const entities = companies.data
  const entityOptions = computed(() => entities.value.filter(e => e.active || e.id === data.value?.legalEntity.id))
  const entity = computed({
    // Before an answer (or when it failed), the server's default: the first active company by name.
    get: () => entityPref.value || data.value?.legalEntity.id || entityOptions.value.find(e => e.active)?.id || '',
    set: (v: string) => { entityPref.value = v; currency.value = '' },
  })
  watch(entities, (list) => { if (entityPref.value && list.length && !list.some(e => e.id === entityPref.value)) entityPref.value = '' })
  watch(error, (e) => { if (e?.statusCode === 404 && entityPref.value) entityPref.value = '' })
  // The last answer that came, so the controls keep their currencies while a new one comes or after one failed.
  // (A computed over the current answer: the server renders with it, as watchers do not run there.)
  const seen = shallowRef<Dashboard | null>(null)
  watch(data, (v) => { if (v) seen.value = v }, { immediate: true })
  const last = computed(() => data.value ?? seen.value)
  const currencyValue = computed({
    get: () => currency.value || data.value?.currency || (last.value?.legalEntity.id === entity.value ? last.value.currency : '') || '',
    set: (v: string) => { currency.value = v === data.value?.legalEntity.currency ? '' : v },
  })

  // The address follows the controls (only what differs from the defaults), so a link opens this same view.
  onMounted(() => {
    watch([prefs, entityPref, currency], () => {
      const p = prefs.value
      const query: Record<string, string> = {
        ...(p.period === 'custom' ? { from: p.from, to: p.to } : p.period !== 'thisYear' ? { period: p.period } : {}),
        ...(p.basis !== 'accrual' ? { basis: p.basis } : {}),
        ...(entityPref.value ? { legalEntityId: entityPref.value } : {}),
        ...(currency.value ? { currency: currency.value } : {}),
      }
      void navigateTo({ query, hash: route.hash }, { replace: true })
    }, { deep: true, immediate: true })
  })

  return { prefs, period, basis, range, rangeOk, months, entity, entityOptions, currencyValue, last, data, error, status, refresh }
}

export type DashboardQueryState = ReturnType<typeof useDashboardQuery>
