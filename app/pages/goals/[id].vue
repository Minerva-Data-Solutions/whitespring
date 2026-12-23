<script setup lang="ts">
// A goal (quick-list-goals 04): progress by its measure and its action (+1 / −1, done), the breakdown — items of
// people's quick lists linked to it (shared by linking) and tasks — and, for whoever manages it, edit, close by hand,
// carry to the next period, stop repeating and archive. Rules live in the API; this page only calls it.
import type { GoalDraft } from '~/components/GoalFields.vue'
import type { GoalItem } from '~/components/GoalCard.vue'
interface Detail extends GoalItem {
  ownerId: string, description: string | null, descriptionHtml: string | null, target: number | null, count: number, closeNote: string | null, closedByName: string | null,
  carriedFromId: string | null, carriedToId: string | null, archivedAt: string | null,
  items: { id: string, title: string, status: 'open' | 'done' | 'missed', day: string | null, ownerId: string, ownerName: string }[]
  tasks: { id: string, title: string, status: string, projectId: string, projectName: string, assigneeId: string | null, dueDate: string | null }[]
}
const route = useRoute()
const { t, locale } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const tz = useTz()
const me = useMe()
const id = computed(() => route.params.id as string)
const { data: g, refresh, error } = await useRead<Detail>(() => `/api/v1/goals/${id.value}`)
useHead({ title: computed(() => g.value?.title ?? t('goals.title')) })
const open = computed(() => !!g.value && g.value.state !== 'closed' && !g.value.archivedAt)
const announce = ref('')

async function post(path: string, body?: object, message?: string) {
  try {
    await $fetch(`/api/v1/goals/${id.value}/${path}` as string, { method: 'POST', ...(['count', 'carry'].includes(path) ? { headers: { 'Idempotency-Key': newKey() } } : {}), body })
    await refresh()
    if (message) announce.value = message
    return true
  }
  catch (e) { toasts.error(e); return false }
}

// Edit (title, description, target, person responsible).
const editing = ref(false)
const draft = reactive<GoalDraft>({ scope: 'company', period: 'week', startsOn: '', title: '', description: '', measure: 'counter', target: '', ownerId: '', repeats: false })
function startEdit() {
  const x = g.value!
  Object.assign(draft, { scope: x.scope, period: x.period, startsOn: x.startsOn, title: x.title, description: x.description ?? '', measure: x.measure, target: x.target ? String(x.target) : '', ownerId: x.ownerId, repeats: x.repeats })
  editing.value = true
}
async function save() {
  try {
    await $fetch(`/api/v1/goals/${id.value}` as string, { method: 'PATCH', body: { title: draft.title, description: draft.description || null, ...(draft.measure === 'counter' ? { target: Number(draft.target) } : {}), ...(draft.scope === 'company' ? { ownerId: draft.ownerId } : {}), version: g.value!.version } })
    editing.value = false
    await refresh()
    announce.value = t('common.saved')
  }
  catch (e) { toasts.error(e) }
}

// Close by hand.
const OUTCOMES = ['achieved', 'partial', 'missed', 'dropped'] as const
const closing = reactive({ outcome: '' as string, note: '' })
async function close() {
  if (await post('close', { outcome: closing.outcome, note: closing.note || null, version: g.value!.version }, t('goals.closedAs', { outcome: t(`goals.outcomes.${closing.outcome}`) }))) Object.assign(closing, { outcome: '', note: '' })
}
async function carry() {
  if (!await confirm({ title: t('goals.carryTitle'), text: t('goals.carryText'), confirmLabel: t('goals.carry') })) return
  try {
    const next = await $fetch<{ id: string }>(`/api/v1/goals/${id.value}/carry` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() } })
    toasts.success(t('goals.carried'))
    await navigateTo(`/goals/${next.id}`)
  }
  catch (e) { toasts.error(e) }
}
async function archive() {
  if (!await confirm({ title: t('goals.archiveTitle'), text: t('goals.archiveText'), confirmLabel: t('goals.archive') })) return
  if (await post('archive', { version: g.value!.version })) await navigateTo('/goals')
}

// Breakdown: an item on my own list, or a task I can see.
const itemTitle = ref('')
async function addItem() {
  const title = itemTitle.value.trim()
  if (!title) return
  try {
    await $fetch('/api/v1/quick-items' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { title, day: todayInTz(tz.value), goalId: id.value } })
    itemTitle.value = ''
    await refresh()
    announce.value = t('goals.itemAdded', { title })
  }
  catch (e) { toasts.error(e) }
}
const q = ref('')
const { data: found } = useRead<{ id: string, title: string, projectName: string, status: string, version: number }[]>('/api/v1/tasks', { query: computed(() => ({ q: q.value || undefined, status: 'pending,ready,in_progress,blocked,in_review' })), immediate: false, watch: [q], default: () => [] })
const candidates = computed(() => (q.value.trim().length < 2 ? [] : found.value.filter(x => !g.value?.tasks.some(y => y.id === x.id)).slice(0, 8)))
async function linkTask(task: { id: string, title: string, version: number }, goalId: string | null) {
  try {
    await $fetch(`/api/v1/tasks/${task.id}` as string, { method: 'PATCH', body: { goalId, version: task.version } })
    q.value = ''
    await refresh()
    announce.value = t(goalId ? 'goals.taskLinked' : 'goals.taskUnlinked', { title: task.title })
  }
  catch (e) { toasts.error(e) }
}
async function unlinkTask(taskId: string, title: string) {
  try {
    const task = await $fetch<{ version: number }>(`/api/v1/tasks/${taskId}`)
    await linkTask({ id: taskId, title, version: task.version }, null)
  }
  catch (e) { toasts.error(e) }
}
const periodLabel = computed(() => (!g.value ? '' : g.value.period === 'week' ? `${t('goals.week')} ${formatDayRange(g.value.startsOn, g.value.endsOn, locale.value)}` : new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${g.value.startsOn}T00:00:00Z`))))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <LoadError v-if="error" @retry="refresh()" />
    <template v-else-if="g">
      <PageHeader :title="g.title" :subtitle="`${g.scope === 'company' ? t('goals.companyOf', { name: g.ownerName }) : t('goals.personal')} · ${periodLabel}`">
        <template #actions>
          <NuxtLink to="/goals" class="btn btn-ghost btn-sm gap-2"><AppIcon name="back" :size="16" />{{ t('goals.title') }}</NuxtLink>
          <button v-if="g.canManage && open" type="button" class="btn btn-sm" :aria-expanded="editing" @click="editing ? (editing = false) : startEdit()">{{ t('common.edit') }}</button>
        </template>
      </PageHeader>
      <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>

      <form v-if="editing" class="unfold card bg-base-100" @submit.prevent="save">
        <div class="card-body gap-4">
          <GoalFields v-model="draft" editing :today="todayInTz(tz)" />
          <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="editing = false">{{ t('common.cancel') }}</button></div>
        </div>
      </form>

      <section class="card bg-base-100" aria-labelledby="h-progress">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <h2 id="h-progress" class="card-title mr-auto">{{ t('goals.progress') }}</h2>
            <span v-if="g.state === 'to_close'" class="badge badge-warning">{{ t('goals.toClose') }}</span>
            <span v-else-if="g.state === 'closed'" class="badge">{{ t(`goals.outcomes.${g.outcome}`) }}</span>
            <span v-else-if="g.reached" class="badge badge-success">{{ t('goals.reached') }}</span>
            <span v-if="g.repeats" class="badge badge-ghost">↻ {{ t(g.period === 'week' ? 'goals.repeatsWeek' : 'goals.repeatsMonth') }}</span>
          </div>
          <GoalProgress :measure="g.measure" :progress="g.progress" />
          <p class="text-meta muted first-letter:uppercase">{{ t(`goals.measureHelp.${g.measure}`) }}</p>
          <div v-if="open" class="flex flex-wrap gap-2">
            <template v-if="g.measure === 'counter'">
              <button type="button" class="btn btn-sm" :aria-label="t('goals.minusOne', { title: g.title })" @click="post('count', { delta: -1 }, t('goals.counted', { n: g.count - 1 }))">−1</button>
              <button type="button" class="btn btn-primary btn-sm" :aria-label="t('goals.plusOne', { title: g.title })" @click="post('count', { delta: 1 }, t('goals.counted', { n: g.count + 1 }))">+1</button>
            </template>
            <button v-else-if="g.measure === 'binary'" type="button" class="btn btn-sm" @click="post(g.doneAt ? 'undo' : 'done', undefined, t(g.doneAt ? 'goals.notDone' : 'goals.doneLabel'))">{{ g.doneAt ? t('goals.undoDone') : t('goals.markDoneShort') }}</button>
          </div>
          <div v-if="g.descriptionHtml" class="prose prose-sm max-w-none" v-html="g.descriptionHtml" />
          <p v-if="g.carriedFromId" class="text-meta"><NuxtLink :to="`/goals/${g.carriedFromId}`" class="link">{{ t('goals.carriedFrom') }}</NuxtLink></p>
          <p v-if="g.carriedToId" class="text-meta"><NuxtLink :to="`/goals/${g.carriedToId}`" class="link">{{ t('goals.carriedTo') }}</NuxtLink></p>
          <p v-if="g.state === 'closed'" class="text-sm">{{ t('goals.closedBy', { name: g.closedByName ?? '—' }) }}<template v-if="g.closeNote">: {{ g.closeNote }}</template></p>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="h-breakdown">
        <div class="card-body gap-4">
          <h2 id="h-breakdown" class="card-title">{{ t('goals.breakdown') }}</h2>
          <div>
            <h3 class="font-semibold">{{ t('goals.items') }}</h3>
            <p v-if="g.scope === 'company'" class="text-meta muted">{{ t('goals.itemsShared') }}</p>
            <p v-if="!g.items.length" class="text-sm muted">{{ t('goals.noItems') }}</p>
            <ul v-else class="rows">
              <li v-for="it in g.items" :key="it.id" class="flex items-center gap-2 py-1.5">
                <span class="flex-1 min-w-0 break-words" :class="{ 'line-through muted': it.status === 'done' }">{{ it.title }}</span>
                <span class="text-meta muted">{{ it.ownerId === me?.id ? t('goals.mine') : it.ownerName }}</span>
                <span class="badge badge-sm">{{ it.status === 'done' ? t('quickList.done') : t('goals.openItem') }}</span>
              </li>
            </ul>
            <form v-if="open" class="flex gap-2 mt-2" @submit.prevent="addItem">
              <label for="goal-item" class="sr-only">{{ t('goals.addItem') }}</label>
              <input id="goal-item" v-model="itemTitle" maxlength="300" class="input input-sm flex-1 min-w-0" :placeholder="t('goals.addItemPlaceholder')">
              <button class="btn btn-sm">{{ t('quickList.add') }}</button>
            </form>
          </div>
          <div>
            <h3 class="font-semibold">{{ t('goals.tasks') }}</h3>
            <p v-if="g.scope === 'company'" class="text-meta muted">{{ t('goals.tasksRule') }}</p>
            <p v-if="!g.tasks.length" class="text-sm muted">{{ t('goals.noTasks') }}</p>
            <ul v-else class="rows">
              <li v-for="task in g.tasks" :key="task.id" class="flex items-center gap-2 py-1.5">
                <div class="flex-1 min-w-0">
                  <span class="break-words" :class="{ 'line-through muted': task.status === 'done' }">{{ task.title }}</span>
                  <NuxtLink :to="`/projects/${task.projectId}`" class="block text-meta muted link link-hover">{{ task.projectName }}</NuxtLink>
                </div>
                <TaskStatusBadge :status="task.status" class="max-sm:hidden" />
                <button v-if="open" type="button" class="btn btn-ghost btn-xs" :aria-label="`${t('goals.unlink')}: ${task.title}`" @click="unlinkTask(task.id, task.title)">{{ t('goals.unlink') }}</button>
              </li>
            </ul>
            <div v-if="open" class="mt-2 flex flex-col gap-1">
              <label for="goal-task" class="label">{{ t('goals.linkTask') }}</label>
              <input id="goal-task" v-model="q" type="search" maxlength="100" class="input input-sm w-full" :placeholder="t('goals.linkTaskPlaceholder')" autocomplete="off">
              <ul v-if="candidates.length" class="rows border border-[var(--line)] rounded-box px-2">
                <li v-for="c in candidates" :key="c.id" class="flex items-center gap-2 py-1.5">
                  <span class="flex-1 min-w-0 break-words">{{ c.title }} <span class="text-meta muted">· {{ c.projectName }}</span></span>
                  <button type="button" class="btn btn-xs" :aria-label="`${t('goals.link')}: ${c.title}`" @click="linkTask(c, g.id)">{{ t('goals.link') }}</button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section v-if="g.canManage && open" class="card bg-base-100" aria-labelledby="h-close">
        <form class="card-body gap-3" @submit.prevent="close">
          <h2 id="h-close" class="card-title">{{ t('goals.closeTitle') }}</h2>
          <p class="text-meta muted">{{ t('goals.closeHelp') }}</p>
          <fieldset class="flex flex-wrap gap-x-4 gap-y-1">
            <legend class="sr-only">{{ t('goals.outcome') }}</legend>
            <label v-for="o in OUTCOMES" :key="o" class="flex items-center gap-2 text-sm"><input v-model="closing.outcome" type="radio" name="goal-outcome" :value="o" required class="radio radio-sm"> {{ t(`goals.outcomes.${o}`) }}</label>
          </fieldset>
          <label class="form-control"><span class="label">{{ t('goals.closeNote') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="closing.note" rows="2" maxlength="2000" class="textarea textarea-sm w-full" /></label>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-primary btn-sm">{{ t('goals.close') }}</button>
            <button v-if="!g.carriedToId" type="button" class="btn btn-sm" @click="carry">{{ t('goals.carry') }}</button>
            <button v-if="g.repeats" type="button" class="btn btn-ghost btn-sm" @click="post('stop-repeat', { version: g.version }, t('goals.repeatStopped'))">{{ t('goals.stopRepeat') }}</button>
            <button type="button" class="btn btn-ghost btn-sm ml-auto" @click="archive">{{ t('goals.archive') }}</button>
          </div>
        </form>
      </section>
      <section v-else-if="g.canManage && g.state === 'closed' && !g.carriedToId" class="flex">
        <button type="button" class="btn btn-sm" @click="carry">{{ t('goals.carry') }}</button>
      </section>
    </template>
  </div>
</template>
