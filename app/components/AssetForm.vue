<script setup lang="ts">
// A new or saved asset (accounting-assets OR-3). «Dades» holds what it depreciates by: name, category (its life is the
// default while the person has not typed one), acquisition and start of use, cost, residual and life (years and months,
// or only months); «Ja estava en ús» opens the opening (what was depreciated before Whitespring, up to the end of a
// month). «Fitxa» holds the rest: the person who has it (SearchPicker over the team), serial number, location,
// investment good and its regularisation date, notes. While the person types, the server computes the schedule (POST
// /accounting/asset-preview, debounced; an answer to an older edit is dropped) and the side card says the quota of a
// whole month, the first month and its quota (prorated, so it can differ), the last month and a life outside the
// category's range; «Quadre d'amortització» shows its months by year, after the side card on a phone. Nothing is
// computed here. A saved asset unchanged shows its own schedule (the server's, with its revisions).
//
// Saving a new asset sends the whole body; a saved one sends only the fields the person changed (`version` is the
// page's), so after a `409 stale` the page reloads the asset, the form keeps the edits and «Desa» applies only them.
// `fiscalLocked` (a disposed asset, or one depreciating in the company's closed period: the text says which): cost,
// residual, life, dates and the opening are read only and never sent.
import { lifeParts, type Asset, type AssetPreview } from '~/utils/assets'

interface Entity { id: string, name: string, currency: string, active: boolean }
interface Category { id: string, name: string, defaultLifeMonths: number, minYears: number | null, maxYears: number | null, active: boolean }

const props = defineProps<{
  asset: Asset | null
  saving?: boolean
  /** Saves the body; resolves when the answer is in, `false` if it was refused (the page replaces `asset` on success). */
  onSave: (body: Record<string, unknown>) => Promise<boolean>
  saveError?: { code: string, message: string } | null
  readonly?: boolean
  /** Why the fiscal fields are read only (disposed, or in the closed period); '' or absent: they change. */
  fiscalLocked?: string
}>()
const emit = defineEmits<{ dirty: [dirty: boolean] }>()
const { t, locale } = useI18n()
const { money } = useFormat()
const message = useErrorMessage()
const tz = useTz()

const [entitiesReq, categoriesReq] = await Promise.all([
  useFetch<Entity[]>('/api/v1/legal-entities', { default: () => [] }),
  useFetch<Category[]>('/api/v1/asset-categories', { default: () => [] }),
])
const entities = computed(() => entitiesReq.data.value.filter(e => e.active || e.id === props.asset?.legalEntity.id))
const categories = computed(() => categoriesReq.data.value.filter(c => c.active || c.id === form.categoryId))

// ---- local edit state (text only)
type Form = {
  legalEntityId: string, name: string, categoryId: string, acquiredOn: string, inServiceOn: string, cost: string, residualValue: string,
  lifeYears: string, lifeMonths: string, inUse: boolean, openingAccumulated: string, openingAsOf: string,
  assignedUserId: string, serialNumber: string, location: string, notes: string, investmentGood: boolean, regularizationUntil: string
}
const lifeText = (months: number | null) => {
  if (months == null) return { lifeYears: '', lifeMonths: '' }
  const p = lifeParts(months)
  return { lifeYears: p.years ? String(p.years) : '', lifeMonths: p.months || !p.years ? String(p.months) : '' }
}
function formOf(a: Asset | null): Form {
  return {
    legalEntityId: a?.legalEntity.id ?? (entities.value.length === 1 ? entities.value[0]!.id : ''), name: a?.name ?? '', categoryId: a?.category.id ?? '',
    acquiredOn: a?.acquiredOn ?? todayInTz(tz.value), inServiceOn: a && a.inServiceOn !== a.acquiredOn ? a.inServiceOn : '',
    cost: a?.cost ?? '', residualValue: a && a.residualValue !== '0.00' ? a.residualValue : '', ...lifeText(a?.lifeMonths ?? null),
    inUse: !!a?.opening, openingAccumulated: a?.opening?.accumulated ?? '', openingAsOf: a?.opening?.asOf ?? '',
    assignedUserId: a?.assignedUser?.id ?? '', serialNumber: a?.serialNumber ?? '', location: a?.location ?? '', notes: a?.notes ?? '',
    investmentGood: a?.investmentGood ?? false, regularizationUntil: a?.regularizationUntil ?? '',
  }
}
const form = reactive<Form>(formOf(props.asset))
const entity = computed(() => entities.value.find(e => e.id === form.legalEntityId) ?? null)
const currency = computed(() => props.asset?.currency ?? entity.value?.currency ?? '')
const category = computed(() => categoriesReq.data.value.find(c => c.id === form.categoryId) ?? null)

// A new asset takes the category's life until the person types one.
const lifeTouched = ref(!!props.asset)
watch(() => form.categoryId, () => {
  if (lifeTouched.value || !category.value) return
  Object.assign(form, lifeText(category.value.defaultLifeMonths))
})

const INT = /^\d{1,4}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const totalMonths = computed(() => {
  const y = form.lifeYears.trim()
  const m = form.lifeMonths.trim()
  if ((y && !INT.test(y)) || (m && !INT.test(m)) || (!y && !m)) return null
  const n = Number(y || 0) * 12 + Number(m || 0)
  return n >= 1 && n <= 1200 ? n : null
})
const nul = (s: string) => (s.trim() ? s.trim() : null)

// ---- the body sent to the API
function bodyOf(f: Form, months: number | null) {
  const opening = f.inUse ? { accumulated: toApiAmount(f.openingAccumulated), asOf: f.openingAsOf } : null
  return {
    name: f.name.trim(), categoryId: f.categoryId, acquiredOn: f.acquiredOn, inServiceOn: f.inServiceOn || f.acquiredOn, cost: toApiAmount(f.cost),
    residualValue: f.residualValue.trim() ? toApiAmount(f.residualValue) : '0', lifeMonths: months, opening,
    assignedUserId: f.assignedUserId || null, serialNumber: nul(f.serialNumber), location: nul(f.location), notes: nul(f.notes),
    investmentGood: f.investmentGood, regularizationUntil: f.investmentGood ? nul(f.regularizationUntil) : null,
  }
}
const FISCAL = ['acquiredOn', 'inServiceOn', 'cost', 'residualValue', 'lifeMonths', 'opening'] as const
const body = () => bodyOf(form, totalMonths.value)
const pristine = ref(JSON.stringify(body()))
const dirty = computed(() => JSON.stringify(body()) !== pristine.value)
watch(dirty, d => emit('dirty', d), { immediate: true })
onBeforeUnmount(() => emit('dirty', false))

/** What the server will get: a new asset all of it; a saved one only what changed since it was read. */
function payload() {
  const b = body() as Record<string, unknown>
  if (!props.asset) {
    const { opening, ...rest } = b
    return { legalEntityId: form.legalEntityId || undefined, ...rest, ...(opening ? { opening } : {}) }
  }
  const before = JSON.parse(pristine.value) as Record<string, unknown>
  return Object.fromEntries(Object.entries(b).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k]) && !(props.fiscalLocked && (FISCAL as readonly string[]).includes(k))))
}

/** The saved state the form started from, field by field. */
let base = formOf(props.asset)
/** Put the form on a saved state: every field the person has not touched follows it, edits stay (compared with it now). */
function rebase(a: Asset | null, all = false) {
  const next = formOf(a)
  for (const k of Object.keys(next) as (keyof Form)[]) if (all || form[k] === base[k]) (form as Record<keyof Form, unknown>)[k] = next[k]
  base = next
  pristine.value = JSON.stringify(bodyOf(next, a?.lifeMonths ?? null))
  schedule()
}
// A new version (saved here, or reloaded after a `409 stale`): what someone else changed comes in, the edits stay.
watch(() => props.asset, a => rebase(a))

// ---- the server's schedule while editing; an answer to an older edit is dropped
const sendable = computed(() => !!form.legalEntityId && AMOUNT_RE.test(form.cost.trim()) && (!form.residualValue.trim() || AMOUNT_RE.test(form.residualValue.trim()))
  && totalMonths.value !== null && DATE.test(form.acquiredOn) && (!form.inServiceOn || DATE.test(form.inServiceOn))
  && (!form.inUse || (AMOUNT_RE.test(form.openingAccumulated.trim()) && DATE.test(form.openingAsOf))))
const preview = ref<AssetPreview | null>(null)
const calcState = ref<'idle' | 'pending' | 'invalid' | 'error'>('idle')
const calcError = ref('')
let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined
function previewBody() {
  const b = body()
  return {
    legalEntityId: form.legalEntityId, cost: b.cost, residualValue: b.residualValue, lifeMonths: b.lifeMonths, inServiceOn: b.inServiceOn,
    ...(b.opening ? { opening: b.opening } : {}), ...(b.categoryId ? { categoryId: b.categoryId } : {}),
    // A saved asset: the server applies its revisions and disposal, as saving would keep them.
    ...(props.asset ? { assetId: props.asset.id } : {}),
  }
}
/** The saved asset's own schedule while nothing that moves it changed. */
const fiscalPristine = computed(() => {
  if (!props.asset) return false
  const now = body() as Record<string, unknown>
  const before = JSON.parse(pristine.value) as Record<string, unknown>
  return [...FISCAL, 'categoryId'].every(k => JSON.stringify(now[k]) === JSON.stringify(before[k]))
})
function schedule() {
  seq++
  clearTimeout(timer)
  if (fiscalPristine.value) { calcState.value = 'idle'; calcError.value = ''; return }
  if (!sendable.value) { calcState.value = 'invalid'; return }
  calcState.value = 'pending'
  timer = setTimeout(calculate, 300)
}
async function calculate() {
  const n = ++seq
  try {
    const r = await $fetch<AssetPreview>('/api/v1/accounting/asset-preview' as string, { method: 'POST', body: previewBody() })
    if (n !== seq) return
    preview.value = r
    calcState.value = 'idle'
    calcError.value = ''
  }
  catch (e) {
    if (n !== seq) return
    calcState.value = 'error'
    calcError.value = message(e)
  }
}
watch(form, schedule, { deep: true })
onMounted(() => { if (!props.asset) schedule() })
onBeforeUnmount(() => clearTimeout(timer))

/** What the side card and the schedule show: the saved asset's, or the preview of the edit. */
const shown = computed(() => {
  const a = props.asset
  if (a && fiscalPristine.value) return { depreciable: a.depreciable, monthlyQuota: a.monthlyQuota, endMonth: a.endMonth, rows: a.schedule, warnings: [] as AssetPreview['warnings'] }
  return calcState.value === 'idle' || calcState.value === 'pending' ? preview.value : null
})
const warning = computed(() => {
  const w = shown.value?.warnings[0]
  if (!w) return ''
  if (w.minYears != null && w.maxYears != null) return t('accounting.assets.rangeWarning', { min: w.minYears, max: w.maxYears })
  return w.minYears != null ? t('accounting.assets.rangeWarningMin', { min: w.minYears }) : t('accounting.assets.rangeWarningMax', { max: w.maxYears })
})
const lifeSummary = computed(() => {
  const n = totalMonths.value
  if (n == null) return t('accounting.assets.lifeInvalid')
  return n % 12 ? t('accounting.assets.lifeTotal', { months: n }) : t('accounting.assets.lifeTotalYears', { months: n, years: n / 12 }, n / 12)
})

// ---- saving: «Desa» is never disabled (a focused button that turns disabled drops the focus)
const lifeInput = ref<HTMLInputElement>()
async function submit() {
  if (props.readonly || props.saving || (props.asset && !dirty.value)) return
  if (totalMonths.value == null) { lifeInput.value?.focus(); return }
  const sent = JSON.stringify(body())
  const ok = await props.onSave(payload())
  // Saved: the form shows it as the server keeps it (e.g. «1200» as «1200.00»), unless the person typed meanwhile.
  if (ok !== false && props.asset && JSON.stringify(body()) === sent) rebase(props.asset, true)
}
const saveState = computed(() => (props.saving ? t('common.saving') : !props.asset ? t('accounting.assets.notRecorded') : dirty.value ? t('accounting.document.unsaved') : t('accounting.document.allSaved')))
const currentPerson = computed(() => props.asset?.assignedUser ?? null)
const m = (v: string | null | undefined) => (v == null ? '—' : money(v, currency.value))
/** The company's proration, said under the quota (from the asset, or from the preview of a new one). */
const proration = computed(() => props.asset?.proration ?? preview.value?.proration ?? null)
const todayMonth = computed(() => todayInTz(tz.value).slice(0, 7))
</script>

<template>
  <form class="grid gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] items-start" v-submit="submit">
    <fieldset :disabled="readonly" class="flex flex-col gap-4 sm:gap-5 min-w-0">
      <section class="card bg-base-100" aria-labelledby="h-asset-main">
        <div class="card-body gap-3">
          <h2 id="h-asset-main" class="section-title">{{ t('accounting.assets.main') }}</h2>
          <div class="grid sm:grid-cols-2 gap-3 items-start">
            <label v-if="!asset && entities.length > 1" class="form-control sm:col-span-2"><span class="label">{{ t('accounting.entity') }}</span>
              <select v-model="form.legalEntityId" required class="select select-sm w-full">
                <option value="" disabled>{{ t('accounting.expenses.pickEntity') }}</option>
                <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
              </select>
            </label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.assets.name') }}</span>
              <input v-model="form.name" required maxlength="200" class="input input-sm w-full" :placeholder="t('accounting.assets.namePlaceholder')">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.assets.category') }}</span>
              <select v-model="form.categoryId" required class="select select-sm w-full" aria-describedby="asset-category-help">
                <option value="" disabled>{{ t('accounting.assets.pickCategory') }}</option>
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
              <span id="asset-category-help" class="text-meta muted">{{ t('accounting.assets.categoryHelp') }}</span>
            </label>
            <fieldset :disabled="!!fiscalLocked" class="contents">
              <label class="form-control"><span class="label">{{ currency ? t('accounting.assets.costIn', { currency }) : t('accounting.assets.cost') }}</span>
                <input v-model="form.cost" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num" aria-describedby="asset-cost-help">
                <span id="asset-cost-help" class="text-meta muted">{{ t('accounting.assets.costHelp') }}</span>
              </label>
              <label class="form-control"><span class="label">{{ t('accounting.assets.acquiredOn') }}</span>
                <input v-model="form.acquiredOn" type="date" required class="input input-sm w-full">
              </label>
              <label class="form-control"><span class="label">{{ t('accounting.assets.inServiceOn') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
                <input v-model="form.inServiceOn" type="date" class="input input-sm w-full" aria-describedby="asset-service-help">
                <span id="asset-service-help" class="text-meta muted">{{ t('accounting.assets.inServiceHelp') }}</span>
              </label>
              <fieldset class="form-control min-w-0">
                <legend class="label mb-1.5">{{ t('accounting.assets.life') }}</legend>
                <div class="flex items-center gap-2">
                  <input v-model="form.lifeYears" inputmode="numeric" pattern="\d{1,3}" maxlength="3" ref="lifeInput" class="input input-sm w-20 num" :aria-label="t('accounting.assets.lifeYears')" aria-describedby="asset-life-help" @input="lifeTouched = true">
                  <span class="text-sm" aria-hidden="true">{{ t('accounting.assets.yearsShort') }}</span>
                  <input v-model="form.lifeMonths" inputmode="numeric" pattern="\d{1,4}" maxlength="4" class="input input-sm w-20 num" :aria-label="t('accounting.assets.lifeMonthsLabel')" aria-describedby="asset-life-help" @input="lifeTouched = true">
                  <span class="text-sm" aria-hidden="true">{{ t('accounting.assets.monthsShort') }}</span>
                </div>
                <span id="asset-life-help" class="text-meta" :class="totalMonths == null ? 'text-error font-semibold' : 'muted'">{{ lifeSummary }}</span>
              </fieldset>
              <label class="form-control"><span class="label">{{ t('accounting.assets.residual') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
                <input v-model="form.residualValue" inputmode="decimal" :pattern="AMOUNT_PATTERN" placeholder="0" class="input input-sm w-full num" aria-describedby="asset-residual-help">
                <span id="asset-residual-help" class="text-meta muted">{{ t('accounting.assets.residualHelp') }}</span>
              </label>
              <div class="sm:col-span-2 flex flex-col gap-3">
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                  <input v-model="form.inUse" type="checkbox" class="checkbox checkbox-sm" aria-describedby="asset-inuse-help">{{ t('accounting.assets.inUse') }}
                </label>
                <p id="asset-inuse-help" class="text-meta muted -mt-2">{{ t('accounting.assets.inUseHelp') }}</p>
                <div v-if="form.inUse" class="grid sm:grid-cols-2 gap-3">
                  <label class="form-control"><span class="label">{{ t('accounting.assets.openingAsOf') }}</span>
                    <input v-model="form.openingAsOf" type="date" required class="input input-sm w-full" aria-describedby="asset-asof-help">
                    <span id="asset-asof-help" class="text-meta muted">{{ t('accounting.assets.openingAsOfHelp') }}</span>
                  </label>
                  <label class="form-control"><span class="label">{{ t('accounting.assets.openingAccumulated') }}</span>
                    <input v-model="form.openingAccumulated" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num" aria-describedby="asset-acc-help">
                    <span id="asset-acc-help" class="text-meta muted">{{ t('accounting.assets.openingAccumulatedHelp') }}</span>
                  </label>
                </div>
              </div>
            </fieldset>
          </div>
          <p v-if="fiscalLocked" class="text-sm muted">{{ fiscalLocked }}</p>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="h-asset-card">
        <div class="card-body gap-3">
          <h2 id="h-asset-card" class="section-title">{{ t('accounting.assets.record') }}</h2>
          <div class="grid sm:grid-cols-2 gap-3 items-start">
            <SearchPicker
              source="people" v-model="form.assignedUserId" :label="t('accounting.assets.person')" :none-label="t('accounting.assets.nobody')"
              :current="currentPerson" :placeholder="t('accounting.personPicker.placeholder')" field-class="w-full"
            />
            <label class="form-control"><span class="label">{{ t('accounting.assets.serialNumber') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.serialNumber" maxlength="100" class="input input-sm w-full font-mono" spellcheck="false">
            </label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.assets.location') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.location" maxlength="200" class="input input-sm w-full">
            </label>
            <div class="form-control">
              <label class="flex items-center gap-2 text-sm cursor-pointer min-h-8">
                <input v-model="form.investmentGood" type="checkbox" class="checkbox checkbox-sm" aria-describedby="asset-investment-help">{{ t('accounting.assets.investmentGood') }}
              </label>
              <span id="asset-investment-help" class="text-meta muted">{{ t('accounting.assets.investmentGoodHelp') }}</span>
            </div>
            <label v-if="form.investmentGood" class="form-control"><span class="label">{{ t('accounting.assets.regularizationUntil') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.regularizationUntil" type="date" class="input input-sm w-full">
            </label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.assets.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full min-h-16" />
            </label>
          </div>
        </div>
      </section>

    </fieldset>

    <div class="max-xl:contents xl:self-stretch">
      <div class="max-xl:contents xl:flex xl:flex-col xl:gap-3 xl:sticky xl:top-20">
        <section class="card bg-base-100" aria-labelledby="h-asset-quota">
          <div class="card-body gap-3">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 id="h-asset-quota" class="section-title">{{ t('accounting.assets.depreciation') }}</h2>
              <p class="text-meta" :class="calcState === 'error' ? 'text-error font-semibold' : 'muted'" role="status" aria-live="polite">
                <template v-if="calcState === 'pending'">{{ t('accounting.document.calculating') }}</template>
                <template v-else-if="calcState === 'invalid'">{{ t('accounting.document.calcPending') }}</template>
                <template v-else-if="calcState === 'error'">{{ calcError }}</template>
              </p>
            </div>
            <dl v-if="shown" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 text-sm" :aria-busy="calcState === 'pending' || undefined">
              <dt>{{ t('accounting.assets.depreciable') }}</dt><dd class="num text-right">{{ m(shown.depreciable) }}</dd>
              <dt class="font-semibold">{{ t('accounting.assets.monthlyQuota') }}</dt><dd class="num text-right font-semibold">{{ m(shown.monthlyQuota) }}</dd>
              <template v-if="shown.rows[0]">
              <dt>{{ t('accounting.assets.firstMonth') }}<span class="block text-meta muted">{{ formatMonth(shown.rows[0].month, locale) }}</span></dt><dd class="num text-right">{{ m(shown.rows[0].quota) }}</dd>
            </template>
              <dt>{{ t('accounting.assets.endMonth') }}</dt><dd class="text-right">{{ shown.endMonth ? formatMonth(shown.endMonth, locale) : '—' }}</dd>
            </dl>
            <p v-if="asset && fiscalPristine && (asset.status === 'fully_depreciated' || asset.status === 'disposed')" class="text-sm font-semibold">{{ t(asset.status === 'disposed' ? 'accounting.assets.noQuotaDisposed' : 'accounting.assets.noQuotaFull') }}</p>
            <p class="text-meta muted">{{ t(proration === 'daily' ? 'accounting.assets.quotaHelpDaily' : proration === 'whole_month' ? 'accounting.assets.quotaHelpWhole' : 'accounting.assets.quotaHelp') }}</p>
            <p v-if="warning" class="text-sm flex gap-1.5"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" /><span>{{ warning }}</span></p>
          </div>
        </section>
        <div
          v-if="!readonly"
          class="z-10 flex flex-wrap items-center gap-x-3 gap-y-2 max-xl:sticky max-xl:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:max-xl:bottom-4
                 max-xl:bg-base-100 max-xl:border-[1.5px] max-xl:border-base-content max-xl:rounded-box max-xl:raised max-xl:px-3 max-xl:py-2"
        >
          <p class="flex-1 min-w-36 xl:order-2 xl:basis-full text-meta" :class="dirty && !saving ? 'font-semibold' : 'muted'" role="status" aria-live="polite">{{ saveState }}</p>
          <button id="asset-save" class="btn btn-primary btn-sm xl:order-1" :aria-busy="saving || undefined">{{ saving ? t('common.saving') : asset ? t('common.save') : t('accounting.assets.register') }}</button>
          <p v-if="saveError" role="alert" class="basis-full xl:order-3 text-sm text-error font-semibold">{{ saveError.message }}</p>
        </div>
      </div>
    </div>
    <!-- After the side card on a phone (the quota and the last month before the months), across the page under the form on a wide screen. -->
    <section class="card bg-base-100 min-w-0 xl:col-span-2" aria-labelledby="h-asset-schedule">
      <div class="card-body gap-3">
        <h2 id="h-asset-schedule" class="section-title">{{ t('accounting.assets.schedule.title') }}</h2>
        <AssetSchedule
          v-if="shown" :rows="shown.rows" :currency="currency" :today="todayMonth" :aria-busy="calcState === 'pending' || undefined"
          :disposed-on="asset && fiscalPristine ? asset.disposal?.disposedOn : null" :opening="asset && fiscalPristine ? asset.opening : null"
        />
        <p v-else class="text-sm muted">{{ t('accounting.document.calcPending') }}</p>
      </div>
    </section>
  </form>
</template>
