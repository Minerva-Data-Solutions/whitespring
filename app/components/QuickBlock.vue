<script setup lang="ts">
// «Nou bloc» after dragging or clicking on empty slots (planning-calendar 04): a non-modal dialog next to the draft.
// Pick a task (the person's own first) or create one, then the block; Esc or a click outside leaves nothing behind.
// If the task is created but the block fails, the task stays chosen here and the dialog says so.
interface TaskOption { id: string, title: string, projectId: string, projectName: string, assigneeId: string | null }
const props = defineProps<{ date: string, start: number, end: number, userId: string, personName: string, warnings: string[] }>()
const emit = defineEmits<{ close: [], saved: [id: string], more: [task: { id: string, title: string } | null] }>()
const { t, locale } = useI18n()
const tz = useTz()
const me = useMe()
const toasts = useToasts()

const OPEN = 'pending,ready,in_progress,blocked,in_review'
const root = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
const uid = useId()
const q = ref('')
const results = ref<TaskOption[]>([])
const searchFailed = ref(false)
const active = ref(0)
const creating = ref(false)
const newTitle = ref('')
const projectId = usePersistedRef('planning.quickProject', '')
const createdTask = ref<TaskOption | null>(null)
const saving = ref(false)
const { data: projects } = useFetch<{ id: string, name: string }[]>('/api/v1/projects', { query: { status: 'draft,active,on_hold' }, default: () => [] })

const when = computed(() => `${formatLongDay(props.date, locale.value)} · ${hhmm(props.start)}–${hhmm(props.end % 1440)} · ${durationLabel(props.end - props.start)} · ${props.personName}`)
/** The options of the list: the tasks found, then «Create the task «…»» when something is typed that no task found is
 * called exactly (so the task just created is not offered twice). */
const options = computed(() => {
  const term = q.value.trim()
  const exists = results.value.some(r => r.title.toLocaleLowerCase() === term.toLocaleLowerCase())
  return [...results.value.map(r => ({ kind: 'task' as const, task: r })), ...(term && !exists ? [{ kind: 'create' as const, task: null }] : [])]
})
const optionId = (i: number) => `${uid}-opt-${i}`
const chosen = computed(() => (creating.value ? null : options.value[active.value]?.task ?? null))

// Search: the person's tasks first, then the others that match (only open ones), up to 8.
let seq = 0
async function search() {
  const mine = ++seq
  const term = q.value.trim()
  const base = { status: OPEN, ...(term ? { q: term } : {}) }
  try {
    const [own, all] = await Promise.all([
      $fetch<TaskOption[]>('/api/v1/tasks', { query: { ...base, assigneeId: props.userId } }),
      term ? $fetch<TaskOption[]>('/api/v1/tasks', { query: base }) : Promise.resolve([]),
    ])
    if (mine !== seq) return
    const seen = new Set(own.map(x => x.id))
    results.value = [...own, ...all.filter(x => !seen.has(x.id))].slice(0, 8)
    // The task just created (when its block failed) stays first, so it is the one chosen.
    const made = createdTask.value
    if (made) results.value = [made, ...results.value.filter(r => r.id !== made.id)].slice(0, 8)
    searchFailed.value = false
    active.value = 0
    // The first answer makes the dialog taller: keep it in view.
    if (mine === 1) void nextTick(() => root.value?.scrollIntoView({ block: 'nearest' }))
  }
  catch {
    if (mine === seq) searchFailed.value = true
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(q, (v) => {
  // Until the server answers, keep only what still matches: Enter must never pick a task the text no longer names.
  const term = v.trim().toLocaleLowerCase()
  results.value = results.value.filter(r => r.title.toLocaleLowerCase().includes(term))
  active.value = 0
  clearTimeout(timer)
  timer = setTimeout(search, 200)
})

function onSearchKey(ev: KeyboardEvent) {
  const n = options.value.length
  if (ev.key === 'ArrowDown' && n) { ev.preventDefault(); active.value = (active.value + 1) % n }
  else if (ev.key === 'ArrowUp' && n) { ev.preventDefault(); active.value = (active.value - 1 + n) % n }
  else if (ev.key === 'Enter') { ev.preventDefault(); pick(active.value) }
}
function pick(i: number) {
  active.value = i
  const o = options.value[i]
  if (!o) return
  if (o.kind === 'create') return startCreate()
  void save()
}
async function startCreate() {
  creating.value = true
  newTitle.value = q.value.trim()
  if (!projects.value.some(p => p.id === projectId.value)) projectId.value = results.value[0]?.projectId ?? ''
  await nextTick()
  root.value?.querySelector<HTMLElement>(`#${CSS.escape(`${uid}-project`)}`)?.focus()
}
async function backToSearch() {
  creating.value = false
  await nextTick()
  input.value?.focus()
}

async function save() {
  if (saving.value) return
  if (creating.value && (!newTitle.value.trim() || !projectId.value)) return
  if (!creating.value && !chosen.value) return
  saving.value = true
  try {
    let taskId = chosen.value?.id
    if (creating.value) {
      try {
        const task = await $fetch<{ id: string, title: string, projectId: string }>(`/api/v1/projects/${projectId.value}/tasks` as string, { method: 'POST', body: { title: newTitle.value.trim(), assigneeId: props.userId } })
        const project = projects.value.find(p => p.id === task.projectId)
        createdTask.value = { id: task.id, title: task.title, projectId: task.projectId, projectName: project?.name ?? '', assigneeId: props.userId }
        taskId = task.id
        // From here on the task exists: whatever happens to the block, it is the one chosen.
        creating.value = false
        q.value = task.title
        results.value = [createdTask.value]
        active.value = 0
      }
      catch (e) { toasts.error(e); return }
    }
    const startsAt = fromZoned(props.date, props.start, tz.value)
    const endsAt = new Date(startsAt.getTime() + (props.end - props.start) * 60000)
    try {
      const res = await $fetch<{ id: string }>('/api/v1/planned-blocks', { method: 'POST', body: { taskId, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), ...(props.userId !== me.value?.id ? { userId: props.userId } : {}) } })
      emit('saved', res.id)
    }
    catch (e) {
      toasts.error(e)
      await nextTick()
      input.value?.focus()
    }
  }
  finally { saving.value = false }
}

// Esc and a click outside cancel; focus starts in the search.
function onOutside(ev: PointerEvent) { if (root.value && !root.value.contains(ev.target as Node)) emit('close') }
onMounted(async () => {
  document.addEventListener('pointerdown', onOutside, true)
  await nextTick()
  input.value?.focus({ preventScroll: true })
  root.value?.scrollIntoView({ block: 'nearest' })
  void search()
})
onBeforeUnmount(() => { document.removeEventListener('pointerdown', onOutside, true); clearTimeout(timer) })
</script>

<template>
  <div ref="root" role="dialog" :aria-labelledby="`${uid}-title`" :aria-describedby="`${uid}-when`" class="plan-quick" @keydown.esc.stop.prevent="emit('close')" @pointerdown.stop @click.stop>
    <h2 :id="`${uid}-title`" class="font-bold">{{ t('planning.newBlock') }}</h2>
    <p :id="`${uid}-when`" class="text-sm muted num mb-2">{{ when }}</p>
    <p v-for="w in warnings" :key="w" class="plan-quick-alert" role="status"><AppIcon name="warn" :size="14" class="shrink-0 mt-0.5" /><span>{{ w }}</span></p>
    <p v-if="createdTask && !creating" class="text-xs mb-2" role="status">{{ t('planning.quick.taskCreated', { title: createdTask.title }) }}</p>

    <template v-if="!creating">
      <label class="sr-only" :for="`${uid}-q`">{{ t('planning.quick.search') }}</label>
      <input
        :id="`${uid}-q`" ref="input" v-model="q" type="text" autocomplete="off" class="input input-sm w-full" :placeholder="t('planning.quick.search')"
        role="combobox" aria-autocomplete="list" :aria-expanded="options.length > 0" :aria-controls="`${uid}-list`" :aria-activedescendant="options.length ? optionId(active) : undefined"
        @keydown="onSearchKey"
      >
      <LoadError v-if="searchFailed" compact class="mt-2" @retry="search()" />
      <ul v-show="options.length" :id="`${uid}-list`" role="listbox" :aria-label="t('planning.quick.tasks')" class="plan-quick-list">
        <li
          v-for="(o, i) in options" :id="optionId(i)" :key="o.task?.id ?? 'create'" role="option" :aria-selected="i === active"
          :class="{ new: o.kind === 'create' }" @pointerdown.prevent @click="o.kind === 'create' ? pick(i) : (active = i)"
        >
          <template v-if="o.task">
            <span class="truncate">{{ o.task.title }}</span>
            <small class="truncate">{{ o.task.projectName }}<template v-if="o.task.assigneeId === userId"> · {{ userId === me?.id ? t('planning.quick.mine') : t('planning.quick.theirs') }}</template></small>
          </template>
          <span v-else class="truncate">{{ t('planning.quick.create', { title: q.trim() }) }}</span>
        </li>
      </ul>
      <p v-if="!options.length && !searchFailed" class="text-xs muted mt-2">{{ t('planning.quick.empty') }}</p>
    </template>

    <form v-else class="flex flex-col gap-2" @submit.prevent="save">
      <label class="form-control"><span class="label">{{ t('planning.quick.title') }}</span><input v-model="newTitle" required maxlength="300" class="input input-sm w-full"></label>
      <label class="form-control"><span class="label">{{ t('common.project') }}</span>
        <select :id="`${uid}-project`" v-model="projectId" required class="select select-sm w-full"><option value="" disabled>—</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option></select>
      </label>
      <button type="button" class="link link-hover text-xs w-fit min-h-6" @click="backToSearch">{{ t('planning.quick.back') }}</button>
    </form>

    <div class="flex items-center justify-between gap-1 mt-3 whitespace-nowrap">
      <button type="button" class="btn btn-ghost btn-sm px-2" @click="emit('more', chosen ? { id: chosen.id, title: chosen.title } : null)">{{ t('planning.quick.more') }}</button>
      <span class="flex gap-1">
        <button type="button" class="btn btn-ghost btn-sm px-2" @click="emit('close')">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-primary btn-sm px-3" :disabled="saving || (creating ? !newTitle.trim() || !projectId : !chosen)" @click="save">{{ creating ? t('planning.quick.createSave') : t('common.save') }}</button>
      </span>
    </div>
  </div>
</template>
