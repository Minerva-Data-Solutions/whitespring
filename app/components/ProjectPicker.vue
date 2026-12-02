<script setup lang="ts">
// The project an expense is charged to (accounting-expenses OR-5): ONE searchable field, an ARIA 1.2 combobox like
// ClientPicker and SupplierPicker. The server searches (GET /accounting/projects?q= by project and client name): a
// projection for whoever has the accounting flag (id, name, client, currency, status); a members-only area's projects
// only to its members.
// Typing opens the list and highlights the first match; the arrows move, Enter picks, Esc closes and puts back the
// project already chosen, and leaving the field never picks anything. `noneLabel` is the first option (no project) and
// the clear button. Archived projects are not offered; the expense's own project is shown even if it is.
interface Project { id: string, name: string, client: { id: string, name: string } | null, currency: string, status: string }
interface Option { id: string, name: string, client?: string | null }
const props = defineProps<{
  label: string
  /** The «no project» option (and the clear button). */
  noneLabel: string
  /** The text of the empty field. */
  placeholder?: string
  /** The expense's own project, shown even when the search does not bring it (or it is archived). */
  current?: { id: string, name: string } | null
  /** Width of the field (default `w-64`). */
  fieldClass?: string
  /** A help text tied to the field. */
  help?: string
  /** A validation message about the choice, shown under the field and tied to it. */
  error?: string
}>()
const model = defineModel<string>({ required: true })
/** The option chosen (its name, for a summary); `id` '' = no project. */
const emit = defineEmits<{ picked: [option: { id: string, name: string }] }>()
const { t } = useI18n()
const LIMIT = 50

const uid = useId()
const inputId = `${uid}-input`
const listId = `${uid}-list`
const optionId = (i: number) => `${uid}-opt-${i}`
const input = ref<HTMLInputElement>()

const text = ref('')
/** The person typed since the last choice: the field shows a search, not the chosen project. */
const editing = ref(false)
const open = ref(false)
const active = ref(-1)
const term = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

const query = computed(() => ({ limit: LIMIT, ...(term.value ? { q: term.value } : {}) }))
const { data: found, status, error: failed, refresh } = useFetch<Project[]>('/api/v1/accounting/projects', { query, default: () => [] })

// Names already seen, so the chosen project keeps its name when a later search does not bring it.
const known = reactive(new Map<string, string>())
watch(found, cs => cs.forEach(c => known.set(c.id, c.name)), { immediate: true })
watch(() => props.current, (c) => { if (c) known.set(c.id, c.name) }, { immediate: true })
const chosenName = computed(() => (model.value ? known.get(model.value) ?? t('accounting.projectPicker.unknown') : ''))
watch(chosenName, (n) => { if (!editing.value) text.value = n }, { immediate: true })

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
const typed = computed(() => (editing.value ? text.value.trim() : ''))
const options = computed<Option[]>(() => {
  let list: Option[] = found.value.map(p => ({ id: p.id, name: p.name, client: p.client?.name ?? null }))
  // Until the server answers for this text, keep only what still matches it.
  if (typed.value && (typed.value !== term.value || status.value === 'pending')) list = list.filter(c => fold(`${c.name} ${c.client ?? ''}`).includes(fold(typed.value)))
  if (!typed.value && model.value && !list.some(c => c.id === model.value) && known.has(model.value)) list.unshift({ id: model.value, name: known.get(model.value)! })
  if (!typed.value) list.unshift({ id: '', name: props.noneLabel })
  return list
})
const searching = computed(() => status.value === 'pending' || (!!typed.value && typed.value !== term.value))
const more = computed(() => found.value.length >= LIMIT)
const expanded = computed(() => open.value && options.value.length > 0)
const message = computed(() => {
  if (!open.value || failed.value) return ''
  if (searching.value && !options.value.length) return t('accounting.projectPicker.searching')
  if (!options.value.length) return t('accounting.projectPicker.none')
  return ''
})
/** What a screen reader hears when the list changes (the visible messages are not live). */
const announce = computed(() => {
  if (!open.value || failed.value) return ''
  if (message.value) return message.value
  return searching.value ? '' : t('accounting.projectPicker.count', { n: options.value.length }, options.value.length)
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
/** Close the list; the field goes back to the project already chosen. */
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
    // A search that picked nothing must never submit the form with the previous project.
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
        :placeholder="placeholder ?? t('accounting.projectPicker.placeholder')"
        class="input input-sm w-full pr-9" :class="{ 'input-error': error }"
        @input="onInput" @keydown="onKey" @click="onClick"
      >
      <button
        v-if="model && !editing" type="button" class="btn btn-ghost btn-xs btn-square absolute right-1 top-1/2 -translate-y-1/2"
        :aria-label="t('accounting.projectPicker.clear', { name: chosenName })" @click="clear"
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
            <span v-if="o.client" class="text-meta muted truncate max-w-[45%] shrink-0">{{ o.client }}</span>
            <template v-if="o.id === model"><AppIcon name="check" :size="14" /><span class="sr-only">{{ t('accounting.projectPicker.chosen') }}</span></template>
          </li>
        </ul>
        <div v-if="failed" class="px-2.5 py-2" @pointerdown.prevent><LoadError compact :text="t('accounting.projectPicker.failed')" @retry="refresh()" /></div>
        <p v-else-if="message" class="px-2.5 py-2 text-sm muted">{{ message }}</p>
        <p v-if="more && open && !failed" :id="`${uid}-more`" class="px-2.5 pt-1 pb-2 text-meta muted border-t border-[var(--line)] mt-1">{{ t('accounting.projectPicker.more') }}</p>
      </div>
    </div>
    <p v-if="help" :id="`${uid}-help`" class="text-meta muted">{{ help }}</p>
    <p class="sr-only" role="status">{{ announce }}</p>
    <p v-if="error" :id="`${uid}-error`" class="text-meta text-error font-semibold">{{ error }}</p>
  </div>
</template>
