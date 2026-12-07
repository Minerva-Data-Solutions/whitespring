<script setup lang="ts">
// The keyboard action picker (keyboard-first OR-3, decision 03): status, person, priority, estimate or due date of the
// current task(s). Mounted once in the layout and opened with `useActionPicker().open({ mode, current, subject })`
// (`useTaskKeys` does it for the letters S, A, P, E, D). A small modal: typing filters (accents and case do not
// matter), ↑↓ move, Enter applies, Esc or the backdrop close without changing anything, and the focus goes back where it
// was. An ARIA 1.2 combobox with its listbox (`aria-activedescendant`), like the command palette.
// - Due date: typed in Catalan (`shared/utils/due-input.ts`: avui, demà, dv, divendres, 15/12, 15/12/2027, cap) with the
//   date it means shown as the option before Enter; otherwise the next days to pick from.
// - Estimate: typed hours (`shared/utils/estimate-input.ts`: 2, 1,5, 1:30, 45 min, cap) or a few usual ones.
// - Person: the team (GET /users?kind=all, as the task sheet), me first; deactivated people only if already assigned.
import type { Picked, PickerMode } from '~/composables/useActionPicker'

interface Person { id: string, name: string, kind?: string, banned?: boolean | null }
interface Option { value: string | number | null, label: string, detail?: string, status?: string }

const { t, locale } = useI18n()
const me = useMe()
const tz = useTz()
const { request, settle } = useActionPicker()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const uid = useId()
const listId = `${uid}-list`
const headingId = `${uid}-heading`
const optionId = (i: number) => `${uid}-opt-${i}`
const text = ref('')
const active = ref(0)
const mode = computed<PickerMode | null>(() => request.value?.mode ?? null)
let opener: HTMLElement | null = null

// People: fetched when first needed, again on each opening (a small list), shown from memory meanwhile.
const people = ref<Person[] | null>(null)
const peopleState = ref<'idle' | 'loading' | 'failed'>('idle')
async function loadPeople() {
  peopleState.value = 'loading'
  try {
    people.value = await $fetch<Person[]>('/api/v1/users', { query: { kind: 'all' } })
    peopleState.value = 'idle'
  }
  catch (e) {
    console.error('[picker] people failed', errorCode(e))
    peopleState.value = 'failed'
  }
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim()
const typed = computed(() => fold(text.value))
const matches = (o: Option) => !typed.value || fold(`${o.label} ${o.detail ?? ''}`).includes(typed.value)
const today = computed(() => todayInTz(tz.value))
const utc = (d: string) => new Date(`${d}T00:00:00Z`)
const weekdayName = (date: string) => cap(new Intl.DateTimeFormat(locale.value, { weekday: 'long', timeZone: 'UTC' }).format(utc(date)))
const dayDetail = (date: string) => formatDay(date, locale.value, today.value, false)
const who = (p: Person) => (p.kind === 'agent' ? `${p.name} (${t('api.agent')})` : p.name)

/** The next days to pick from: today, tomorrow, then each weekday's next date, and «no due date». */
const dueSuggestions = computed<Option[]>(() => {
  const d0 = today.value
  const d1 = addDays(d0, 1)
  const days = [2, 3, 4, 5, 6, 7].map(n => addDays(d0, n))
  return [
    { value: d0, label: t('taskKeys.due.today'), detail: dayDetail(d0) },
    { value: d1, label: t('taskKeys.due.tomorrow'), detail: dayDetail(d1) },
    ...days.map(d => ({ value: d, label: weekdayName(d), detail: dayDetail(d) })),
    { value: null, label: t('taskKeys.due.none') },
  ]
})
const ESTIMATES = [30, 60, 120, 240, 480]

const options = computed<Option[]>(() => {
  switch (mode.value) {
    case 'status': return TASK_STATUSES.map(s => ({ value: s, label: t(`tasks.status.${s}`), status: s })).filter(matches)
    case 'priority': return TASK_PRIORITIES.map(p => ({ value: p, label: t(`tasks.priorities.${p}`) })).filter(matches)
    case 'assignee': {
      const current = request.value?.current
      const list = (people.value ?? []).filter(p => !p.banned || p.id === current)
      const mine = list.filter(p => p.id === me.value?.id)
      return [{ value: null, label: t('tasks.unassigned') }, ...[...mine, ...list.filter(p => p.id !== me.value?.id)].map(p => ({ value: p.id, label: who(p) }))].filter(matches)
    }
    case 'due': {
      if (!typed.value) return dueSuggestions.value
      const parsed = parseDueInput(text.value, today.value)
      if (parsed === null) return [{ value: null, label: t('taskKeys.due.none') }]
      if (parsed !== 'invalid') return [{ value: parsed, label: cap(formatLongDay(parsed)), detail: relative(parsed) }]
      return dueSuggestions.value.filter(matches)
    }
    case 'estimate': {
      if (!typed.value) return [...ESTIMATES.map(m => ({ value: m, label: formatMinutes(m) })), { value: null, label: t('taskKeys.estimate.none') }]
      const parsed = parseEstimateInput(text.value)
      if (parsed === null) return [{ value: null, label: t('taskKeys.estimate.none') }]
      return parsed === 'invalid' ? [] : [{ value: parsed, label: formatMinutes(parsed) }]
    }
    default: return []
  }
})
const formatLongDay = (d: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long', ...(d.slice(0, 4) === today.value.slice(0, 4) ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(utc(d))
/** «avui», «demà», «d'aquí a 4 dies», «fa 3 dies». */
function relative(d: string) {
  const n = daysUntil(d, today.value)
  return n === 0 ? t('taskKeys.due.today') : n === 1 ? t('taskKeys.due.tomorrow') : n > 0 ? t('taskKeys.due.inDays', { n }, n) : t('taskKeys.due.daysAgo', { n: -n }, -n)
}

const loading = computed(() => mode.value === 'assignee' && !people.value && peopleState.value === 'loading')
const message = computed(() => {
  if (options.value.length) return ''
  if (loading.value) return t('taskKeys.picker.loading')
  if (mode.value === 'due') return t('taskKeys.due.invalid')
  if (mode.value === 'estimate') return t('taskKeys.estimate.invalid')
  return t('taskKeys.picker.none')
})
const announce = computed(() => message.value || t('taskKeys.picker.count', { n: options.value.length }, options.value.length))
const placeholder = computed(() => (mode.value === 'due' ? t('taskKeys.due.placeholder') : mode.value === 'estimate' ? t('taskKeys.estimate.placeholder') : t('taskKeys.picker.placeholder')))
const isCurrent = (o: Option) => request.value?.current !== undefined && o.value === request.value.current

// The current value is highlighted when the picker opens, also once the people have arrived.
let placed = false
watch(options, (list) => {
  if (!typed.value && !placed) {
    const i = list.findIndex(isCurrent)
    if (i >= 0) { active.value = i; placed = true; return }
  }
  if (typed.value) active.value = 0
  else if (active.value >= list.length) active.value = Math.max(0, list.length - 1)
})
watch(active, i => nextTick(() => document.getElementById(optionId(i))?.scrollIntoView({ block: 'nearest' })))

watch(request, async (r, old) => {
  if (!r) { if (dialog.value?.open) dialog.value.close(); return }
  if (!old) opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  text.value = ''
  if (r.mode === 'assignee') void loadPeople()
  const i = options.value.findIndex(isCurrent)
  active.value = i >= 0 ? i : 0
  placed = i >= 0
  await nextTick()
  if (!dialog.value?.open) dialog.value?.showModal()
  input.value?.focus()
})

function finish(p: Picked | null) {
  const back = opener
  opener = null
  dialog.value?.close()
  if (back?.isConnected) back.focus()
  settle(p)
}
/** Esc or the backdrop: nothing changes. */
function onClose() { if (request.value) finish(null) }
function pick(o: Option | undefined) {
  if (o) finish({ value: o.value, label: o.label })
}
function onKey(e: KeyboardEvent) {
  const n = options.value.length
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (n) active.value = e.key === 'ArrowDown' ? (active.value + 1) % n : (active.value - 1 + n) % n
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    pick(options.value[active.value])
  }
}
</script>

<template>
  <dialog ref="dialog" class="modal items-start pt-[14vh]" :aria-labelledby="headingId" @close="onClose">
    <div v-if="request" class="modal-box p-0 max-w-md">
      <h2 :id="headingId" class="px-3 pt-3 pb-1 text-meta muted truncate">
        {{ t(`taskKeys.picker.title.${request.mode}`) }}<template v-if="request.subject"> · {{ request.subject }}</template>
      </h2>
      <input
        ref="input" v-model="text" type="text" role="combobox" aria-expanded="true" :aria-controls="listId" aria-autocomplete="list"
        :aria-activedescendant="options[active] ? optionId(active) : undefined" :aria-labelledby="headingId"
        autocomplete="off" spellcheck="false" maxlength="100"
        class="input input-ghost w-full border-0 border-b border-base-300 rounded-none focus:outline-none text-base"
        :placeholder="placeholder" @keydown="onKey"
      >
      <ul :id="listId" role="listbox" :aria-labelledby="headingId" class="max-h-[50vh] overflow-y-auto p-2">
        <li
          v-for="(o, i) in options" :id="optionId(i)" :key="String(o.value)" role="option" :aria-selected="i === active"
          class="px-2 py-2 rounded-box flex items-center gap-2 cursor-pointer" :class="{ 'bg-base-200 font-semibold': i === active }"
          @pointerdown.prevent @mouseenter="active = i" @click="pick(o)"
        >
          <span v-if="o.status" class="badge badge-sm status-pill" :class="`status-${o.status}`">{{ o.label }}</span>
          <span v-else class="flex-1 min-w-0 truncate">{{ o.label }}</span>
          <span v-if="o.status" class="flex-1" />
          <span v-if="o.detail" class="text-meta muted shrink-0">{{ o.detail }}</span>
          <template v-if="isCurrent(o)"><AppIcon name="check" :size="14" /><span class="sr-only">{{ t('taskKeys.picker.current') }}</span></template>
        </li>
      </ul>
      <div v-if="mode === 'assignee' && peopleState === 'failed' && !people" class="px-3 pb-2"><LoadError compact :text="t('taskKeys.picker.peopleFailed')" @retry="loadPeople()" /></div>
      <p v-else-if="message" class="px-3 pb-3 text-sm muted">{{ message }}</p>
      <p class="px-3 py-2 text-meta muted border-t border-base-300">{{ t('taskKeys.picker.footer') }}</p>
      <p class="sr-only" role="status">{{ announce }}</p>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>
