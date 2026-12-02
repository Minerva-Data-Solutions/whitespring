<script setup lang="ts">
// The client of an invoice or quote, or the client filter of their lists (accounting-invoicing). The server searches
// (GET /accounting/clients?q=), so every client can be picked however many there are: the select shows the first
// matches and the search field below narrows them. A native select keeps picking by typing and the keyboard as is.
interface Client { id: string, name: string, status: string }
const props = defineProps<{
  label: string
  /** Lists: inactive clients too, and an «any» option with this text. */
  anyLabel?: string
  /** Forms: the disabled first option until one is picked. */
  placeholder?: string
  /** The document's own client, shown even when the search does not bring it (or it is inactive). */
  current?: { id: string, name: string } | null
  required?: boolean
  selectClass?: string
}>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()
const LIMIT = 50

const search = ref('')
const term = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { term.value = v.trim() }, 250)
})
onBeforeUnmount(() => clearTimeout(timer))

const query = computed(() => ({ limit: LIMIT, ...(term.value ? { q: term.value } : {}), ...(props.anyLabel ? {} : { status: 'active' }) }))
const { data: found } = useFetch<Client[]>('/api/v1/accounting/clients', { query, default: () => [] })

// Names already seen, so the picked client stays in the list when a later search does not match it.
const known = reactive(new Map<string, string>())
watch(found, cs => cs.forEach(c => known.set(c.id, c.name)), { immediate: true })
watch(() => props.current, (c) => { if (c) known.set(c.id, c.name) }, { immediate: true })
const options = computed(() => {
  const list = found.value.map(c => ({ id: c.id, name: c.name }))
  if (model.value && !list.some(c => c.id === model.value) && known.has(model.value)) list.unshift({ id: model.value, name: known.get(model.value)! })
  return list
})
const more = computed(() => found.value.length >= LIMIT)
const uid = useId()
</script>

<template>
  <div class="flex flex-col gap-1">
    <label class="form-control"><span class="label">{{ label }}</span>
      <select v-model="model" :required="required" :class="['select select-sm', selectClass ?? 'w-64']" :aria-describedby="more ? `${uid}-more` : undefined">
        <option v-if="anyLabel" value="">{{ anyLabel }}</option>
        <option v-else-if="placeholder" value="" disabled>{{ placeholder }}</option>
        <option v-for="c in options" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
    </label>
    <input v-model="search" type="search" maxlength="100" :aria-label="t('accounting.clientPicker.search', { label })" :placeholder="t('accounting.clientPicker.placeholder')" :class="['input input-xs', selectClass ?? 'w-64']">
    <p v-if="more" :id="`${uid}-more`" class="text-meta muted">{{ t('accounting.clientPicker.more') }}</p>
  </div>
</template>
