<script setup lang="ts">
// One searchable field over a server list (accounting-invoicing, accounting-expenses OR-1 and OR-5): the client of an
// invoice or quote, the supplier of an expense, the project it is charged to, or the same filters on their lists. An
// ARIA 1.2 combobox (like QuickBlock and the command palette). The server searches (`source`: GET /accounting/clients,
// /suppliers by name, legal name and tax id, /accounting/projects by project and client name), so everything can be
// found however much there is. Typing opens the list and highlights the first match; the arrows move, Enter picks, Esc
// closes and puts back what was already chosen, and leaving the field never picks anything. While a search is on its
// way the list keeps only what still matches the text, so Enter never picks something the text no longer names.
// Loading, «nothing found» and a failed search (with «Torna-ho a provar») are told apart.
// An empty first option (and a clear button): `anyLabel` on lists (inactive or archived ones offered too; the label is
// also the empty field's text) or `noneLabel` (e.g. «Cap projecte»). Projects: a members-only area's only to its members
// (the server decides); archived projects are not offered.
// People (accounting-assets OR-3, the person who has an asset): GET /users, the team's internal people (not agents). The
// team is small and that route has no search, so the whole list comes once and is filtered here (`local`); a form
// offers only active people, a list filter (`anyLabel`) the deactivated ones too.
// Invoices (accounting-assets OR-5, the sale invoice of a disposal): GET /invoices, searched by the server (number and
// client); a form offers only issued invoices (not credit notes), `params` narrows them (e.g. to one company).
type Source = 'clients' | 'suppliers' | 'projects' | 'people' | 'invoices'
interface Option { id: string, name: string, detail?: string | null }
interface Found { id: string, name: string, taxId?: string | null, client?: { name: string } | null, banned?: boolean | null }
interface InvoiceItem { id: string, kind: string, number: string | null, client: { name: string } }
const SOURCES: Record<Source, { url: string, i18n: string, activeOnly: Record<string, string>, detail: (f: Found) => string | null | undefined, detailClass: string, local?: boolean, transform?: (raw: unknown) => Found[] }> = {
  clients: { url: '/api/v1/accounting/clients', i18n: 'accounting.clientPicker', activeOnly: { status: 'active' }, detail: () => undefined, detailClass: '' },
  suppliers: { url: '/api/v1/suppliers', i18n: 'accounting.supplierPicker', activeOnly: { active: 'true' }, detail: f => f.taxId, detailClass: 'font-mono' },
  projects: { url: '/api/v1/accounting/projects', i18n: 'accounting.projectPicker', activeOnly: {}, detail: f => f.client?.name ?? null, detailClass: 'truncate max-w-[45%]' },
  people: { url: '/api/v1/users', i18n: 'accounting.personPicker', activeOnly: {}, detail: () => undefined, detailClass: '', local: true },
  invoices: {
    url: '/api/v1/invoices', i18n: 'accounting.invoicePicker', activeOnly: { status: 'issued' }, detail: f => f.client?.name ?? null, detailClass: 'truncate max-w-[55%]',
    transform: raw => (raw as { items: InvoiceItem[] }).items.filter(i => i.kind === 'invoice' && i.number).map(i => ({ id: i.id, name: i.number!, client: i.client })),
  },
}
const props = defineProps<{
  source: Source
  label: string
  /** Lists: inactive or archived ones too, and an «any» option (and a clear button) with this text. */
  anyLabel?: string
  /** Forms: a «none» first option (and the clear button). */
  noneLabel?: string
  /** Forms: the text of the empty field. */
  placeholder?: string
  /** The record's own choice, shown even when the search does not bring it (or it is inactive or archived). */
  current?: { id: string, name: string } | null
  required?: boolean
  /** Width of the field (default `w-64`). */
  fieldClass?: string
  /** A help text tied to the field. */
  help?: string
  /** A validation message about the choice, shown under the field and tied to it. */
  error?: string
  /** More filters for the server's list (e.g. `{ legalEntityId }`). */
  params?: Record<string, string>
}>()
const model = defineModel<string>({ required: true })
/** The option chosen (its name, for a summary); `id` '' = the empty option. */
const emit = defineEmits<{ picked: [option: { id: string, name: string }] }>()
const { t } = useI18n()
const LIMIT = 50
const src = SOURCES[props.source]
/** A text of this source's picker (`accounting.clientPicker.none`…). */
const k = (key: string) => `${src.i18n}.${key}`
const emptyLabel = computed(() => props.anyLabel ?? props.noneLabel)

const uid = useId()
const inputId = `${uid}-input`
const listId = `${uid}-list`
const optionId = (i: number) => `${uid}-opt-${i}`
const input = ref<HTMLInputElement>()

const text = ref('')
/** The person typed since the last choice: the field shows a search, not what is chosen. */
const editing = ref(false)
const open = ref(false)
const active = ref(-1)
const term = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

const query = computed(() => (src.local ? {} : { limit: LIMIT, ...(term.value ? { q: term.value } : {}), ...(props.anyLabel ? {} : src.activeOnly), ...props.params }))
const fetched = useFetch<Found[]>(src.url, { query, default: () => [], ...(src.transform ? { transform: src.transform as (raw: Found[]) => Found[] } : {}) })
const { status, error: failed, refresh } = fetched
/** A local source: deactivated ones only on a list filter. */
const found = computed(() => (src.local && !props.anyLabel ? fetched.data.value.filter(f => !f.banned) : fetched.data.value))

// Names already seen, so the choice keeps its name when a later search does not bring it.
const known = reactive(new Map<string, string>())
watch(found, cs => cs.forEach(c => known.set(c.id, c.name)), { immediate: true })
watch(() => props.current, (c) => { if (c) known.set(c.id, c.name) }, { immediate: true })
const chosenName = computed(() => (model.value ? known.get(model.value) ?? t(k('unknown')) : ''))
watch(chosenName, (n) => { if (!editing.value) text.value = n }, { immediate: true })

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
const typed = computed(() => (editing.value ? text.value.trim() : ''))
const options = computed<Option[]>(() => {
  let list: Option[] = found.value.map(f => ({ id: f.id, name: f.name, detail: src.detail(f) }))
  // Until the server answers for this text, keep only what still matches it.
  if (typed.value && (src.local || typed.value !== term.value || status.value === 'pending')) list = list.filter(c => fold(`${c.name} ${c.detail ?? ''}`).includes(fold(typed.value)))
  if (!typed.value && model.value && !list.some(c => c.id === model.value) && known.has(model.value)) list.unshift({ id: model.value, name: known.get(model.value)! })
  if (emptyLabel.value && !typed.value) list.unshift({ id: '', name: emptyLabel.value })
  return list
})
const searching = computed(() => status.value === 'pending' || (!src.local && !!typed.value && typed.value !== term.value))
const more = computed(() => !src.local && found.value.length >= LIMIT)
const expanded = computed(() => open.value && options.value.length > 0)
const message = computed(() => {
  if (!open.value || failed.value) return ''
  if (searching.value && !options.value.length) return t(k('searching'))
  if (!options.value.length) return t(k('none'))
  return ''
})
/** What a screen reader hears when the list changes (the visible messages are not live). */
const announce = computed(() => {
  if (!open.value || failed.value) return ''
  if (message.value) return message.value
  return searching.value ? '' : t(k('count'), { n: options.value.length }, options.value.length)
})

watch(options, (list) => {
  if (!open.value) return
  if (editing.value) active.value = list.length ? 0 : -1
  else if (active.value >= list.length) active.value = list.length - 1
})
watch(active, i => nextTick(() => { if (i >= 0) document.getElementById(optionId(i))?.scrollIntoView({ block: 'nearest' }) }))

function show() {
  if (input.value?.readOnly) return
  open.value = true
  const i = options.value.findIndex(o => o.id === model.value)
  active.value = i >= 0 ? i : options.value.length ? 0 : -1
}
/** Close the list; the field goes back to what was already chosen. */
function close() {
  open.value = false
  active.value = -1
  if (editing.value) {
    editing.value = false
    text.value = chosenName.value
    clearTimeout(timer)
    term.value = ''
  }
}
function pick(o: Option) {
  if (o.id) known.set(o.id, o.name)
  model.value = o.id
  emit('picked', { id: o.id, name: o.id ? o.name : '' })
  editing.value = false
  text.value = o.id ? o.name : ''
  clearTimeout(timer)
  term.value = ''
  open.value = false
  active.value = -1
  input.value?.focus()
}
function onInput(e: Event) {
  text.value = (e.target as HTMLInputElement).value
  editing.value = true
  open.value = true
  clearTimeout(timer)
  timer = setTimeout(() => { term.value = text.value.trim() }, 200)
}
function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLInputElement).readOnly) return
  const n = options.value.length
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (!open.value) return show()
    if (!n) return
    active.value = e.key === 'ArrowDown' ? (active.value + 1) % n : (active.value - 1 + n) % n
  }
  else if (e.key === 'Enter') {
    const o = open.value ? options.value[active.value] : undefined
    if (o) { e.preventDefault(); pick(o) }
    // A search that picked nothing must never submit the form with the previous choice.
    else if (editing.value) e.preventDefault()
  }
  else if (e.key === 'Escape' && (open.value || editing.value)) {
    e.preventDefault()
    e.stopPropagation()
    close()
  }
}
/** A click opens the list, or closes it unless a search is being typed (placing the caret must not undo it). */
function onClick() {
  if (!open.value) show()
  else if (!editing.value) close()
}
function onLeave(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) close()
}
function clear() {
  pick({ id: '', name: '' })
}
const describedBy = computed(() => [props.help ? `${uid}-help` : '', props.error ? `${uid}-error` : '', more.value && open.value ? `${uid}-more` : ''].filter(Boolean).join(' ') || undefined)
</script>

<template>
  <div class="form-control relative" :class="fieldClass ?? 'w-64'" @focusout="onLeave">
    <label :for="inputId" class="label">{{ label }}</label>
    <div class="relative">
      <input
        :id="inputId" ref="input" :value="text" type="text" autocomplete="off" spellcheck="false" maxlength="100"
        role="combobox" aria-autocomplete="list" :aria-expanded="expanded" :aria-controls="listId"
        :aria-activedescendant="expanded && active >= 0 ? optionId(active) : undefined"
        :aria-invalid="error ? true : undefined" :aria-describedby="describedBy"
        :required="required" :placeholder="anyLabel ?? placeholder ?? t(k('placeholder'))"
        class="input input-sm w-full pr-9" :class="{ 'input-error': error }"
        @input="onInput" @keydown="onKey" @click="onClick"
      >
      <button
        v-if="emptyLabel && model && !editing" type="button" class="btn btn-ghost btn-xs btn-square absolute right-1 top-1/2 -translate-y-1/2"
        :aria-label="t(k('clear'), { name: chosenName })" @click="clear"
      ><AppIcon name="close" :size="14" /></button>
      <AppIcon v-else name="right" :size="14" class="rotate-90 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none muted" />
      <div v-show="open && (expanded || message || failed)" class="popover absolute left-0 right-0 top-full z-30 mt-1.5 min-w-56 bg-base-100 p-1">
        <ul v-show="expanded" :id="listId" role="listbox" :aria-label="label" class="max-h-72 overflow-y-auto">
          <li
            v-for="(o, i) in options" :id="optionId(i)" :key="o.id || 'any'" role="option" :aria-selected="i === active"
            class="flex items-center gap-2 px-2.5 py-2 rounded-field text-sm cursor-pointer" :class="{ 'bg-base-200 font-semibold': i === active }"
            @pointerdown.prevent @mouseenter="active = i" @click="pick(o)"
          >
            <span class="flex-1 min-w-0 truncate">{{ o.name }}</span>
            <span v-if="o.detail" class="text-meta muted shrink-0" :class="src.detailClass">{{ o.detail }}</span>
            <template v-if="o.id === model && (o.id || emptyLabel)"><AppIcon name="check" :size="14" /><span class="sr-only">{{ t(k('chosen')) }}</span></template>
          </li>
        </ul>
        <div v-if="failed" class="px-2.5 py-2" @pointerdown.prevent><LoadError compact :text="t(k('failed'))" @retry="refresh()" /></div>
        <p v-else-if="message" class="px-2.5 py-2 text-sm muted">{{ message }}</p>
        <p v-if="more && open && !failed" :id="`${uid}-more`" class="px-2.5 pt-1 pb-2 text-meta muted border-t border-[var(--line)] mt-1">{{ t(k('more')) }}</p>
      </div>
    </div>
    <p v-if="help" :id="`${uid}-help`" class="text-meta muted">{{ help }}</p>
    <p class="sr-only" role="status">{{ announce }}</p>
    <p v-if="error" :id="`${uid}-error`" class="text-meta text-error font-semibold">{{ error }}</p>
  </div>
</template>
