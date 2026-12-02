<script setup lang="ts">
// My quick list on Today (quick-list-goals 02–05): add with one line and Enter, today with what carried over, the
// items waiting for a decision, and the next days, later and «no day» folded. Moving works three equivalent ways —
// drag (mouse), Alt+↑/↓ (reorder) and the «Move…» menu (another day) — each announced, with focus back on the item.
// Carry-over and grouping come from the API; this only draws them.
import type { Item } from './QuickItem.vue'
import type { QuickDraft } from './QuickItemFields.vue'
interface List { today: string, decide: Item[], days: { day: string, items: Item[], upcoming: { seriesId: string, title: string }[] }[], later: Item[], noDay: Item[] }
const { t, locale } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const { data, refresh, error } = useFetch<List>('/api/v1/quick-list')
const announce = ref('')
const title = ref('')
const more = ref(false)
const extra = reactive<QuickDraft>({ title: '', day: '', note: '', clientId: '', projectId: '', goalId: '', repeat: null })
const todayGroup = computed(() => data.value?.days[0])
// Today shows its first open items; the rest on request, and what was done today folded (ui-review v0.24.0).
const TODAY_SHOWN = 5
const allToday = ref(false)
const openToday = computed(() => todayGroup.value?.items.filter(x => x.status === 'open') ?? [])
const doneToday = computed(() => todayGroup.value?.items.filter(x => x.status !== 'open') ?? [])
const shownToday = computed(() => (allToday.value ? openToday.value : openToday.value.slice(0, TODAY_SHOWN)))
const ahead = computed(() => (data.value?.days.slice(1) ?? []).filter(d => d.items.length || d.upcoming.length))
const dayName = (d: string) => formatLongDay(d, locale.value)
const whereLabel = (day: string | null) => !day ? t('quickList.to.noDay') : day === data.value?.today ? t('quickList.to.today') : dayName(day)

async function after(id: string, message: string) {
  await refresh()
  announce.value = message
  // An item past the first few of today unfolds the rest, so the focus can stay on it.
  if (openToday.value.findIndex(x => x.id === id) >= TODAY_SHOWN) allToday.value = true
  await nextTick()
  const el = document.getElementById(`qi-${id}`)
  // Moved into a folded day: unfold it so focus can stay on the item.
  const folded = el?.closest('details')
  if (folded && !folded.open) folded.open = true
  el?.focus()
}
// One add at a time: while a request is out the text is read-only and the options locked (what is typed then cannot
// be lost when the form resets), Enter and the button do nothing; on an error everything stays.
const adding = ref(false)
async function add() {
  const name = title.value.trim()
  if (!name || adding.value) return
  adding.value = true
  const day = more.value ? (extra.day || null) : data.value?.today
  try {
    await $fetch('/api/v1/quick-items' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { title: name, day, ...(more.value ? { note: extra.note || null, clientId: extra.clientId || null, projectId: extra.projectId || null, goalId: extra.goalId || null, repeat: extra.repeat } : {}) } })
    title.value = ''
    Object.assign(extra, { day: data.value?.today ?? '', note: '', clientId: '', projectId: '', goalId: '', repeat: null })
    more.value = false
    await refresh()
    // What I just added is never hidden behind «show more».
    if (day === data.value?.today && openToday.value.length > TODAY_SHOWN) allToday.value = true
    announce.value = t('quickList.added', { title: name, where: whereLabel(day ?? null) })
  }
  catch (e) { toasts.error(e) }
  finally { adding.value = false }
}
function toggleMore() {
  more.value = !more.value
  if (more.value && !extra.day) extra.day = data.value?.today ?? ''
}
async function toggle(it: Item) {
  try {
    await $fetch(`/api/v1/quick-items/${it.id}/${it.status === 'open' ? 'done' : 'undo'}` as string, { method: 'POST', body: { version: it.version } })
    await after(it.id, t(it.status === 'open' ? 'quickList.markedDone' : 'quickList.reopened', { title: it.title }))
  }
  catch (e) { toasts.error(e); await refresh() }
}
async function move(it: Item, body: { day?: string | null, beforeId?: string, afterId?: string }, message: string) {
  try {
    await $fetch(`/api/v1/quick-items/${it.id}/move` as string, { method: 'POST', body: { ...body, version: it.version } })
    await after(it.id, message)
  }
  catch (e) { toasts.error(e); await refresh() }
}
const toDay = (it: Item, day: string | null) => move(it, { day }, t('quickList.movedTo', { title: it.title, where: whereLabel(day) }))
function reorder(group: Item[], it: Item, dir: -1 | 1) {
  const open = group.filter(x => x.status === 'open')
  const i = open.findIndex(x => x.id === it.id)
  const other = open[i + dir]
  if (!other) { announce.value = t(dir < 0 ? 'quickList.alreadyFirst' : 'quickList.alreadyLast', { title: it.title }); return }
  void move(it, dir < 0 ? { beforeId: other.id } : { afterId: other.id }, t('quickList.reordered', { title: it.title, n: i + dir + 1, total: open.length }))
}
// Saving a repetition can also change the following ones (the series), which take effect from the next.
async function save(it: Item, d: QuickDraft, applySeries: boolean, done: (ok: boolean) => void = () => {}) {
  const links = { note: d.note || null, clientId: d.clientId || null, projectId: d.projectId || null }
  const goal = { goalId: d.goalId || null }
  try {
    await $fetch(`/api/v1/quick-items/${it.id}` as string, { method: 'PATCH', body: { title: d.title, day: d.day || null, ...links, ...goal, version: it.version } })
    if (applySeries && it.series) await $fetch(`/api/v1/quick-series/${it.series.id}` as string, { method: 'PATCH', body: { title: d.title, ...links, ...(d.repeat ? { repeat: d.repeat } : {}), version: it.series.version } })
    done(true)
    await after(it.id, t(applySeries ? 'quickList.savedSeries' : 'common.saved'))
  }
  // The form keeps what was typed; the list is not reloaded under it.
  catch (e) { toasts.error(e); done(false) }
}
async function convert(it: Item, x: { projectId: string, assigneeId: string | null, dueDate: string | null }) {
  try {
    await $fetch(`/api/v1/quick-items/${it.id}/convert` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...x, version: it.version } })
    await after(it.id, t('quickList.converted', { title: it.title }))
  }
  catch (e) { toasts.error(e) }
}
async function stop(it: Item) {
  if (!it.series || !await confirm({ title: t('quickList.stopTitle', { title: it.title }), text: t('quickList.stopText'), confirmLabel: t('quickList.stopRepeat') })) return
  try {
    await $fetch(`/api/v1/quick-series/${it.series.id}/stop` as string, { method: 'POST', body: { version: it.series.version } })
    await after(it.id, t('quickList.stopped', { title: it.title }))
  }
  catch (e) { toasts.error(e) }
}
async function remove(it: Item, series: boolean) {
  if (!await confirm({ title: t(series ? 'quickList.deleteSeriesTitle' : 'quickList.deleteTitle', { title: it.title }), text: t(series ? 'quickList.deleteSeriesText' : 'quickList.deleteText'), confirmLabel: t('common.delete'), danger: true })) return
  try {
    await $fetch(`/api/v1/quick-items/${it.id}` as string, { method: 'DELETE', query: series ? { series: 'true' } : undefined })
    await refresh()
    announce.value = t('quickList.deleted', { title: it.title })
    // The row is gone: the focus goes to the box to add, never to the page's start.
    document.getElementById('quick-new')?.focus()
  }
  catch (e) { toasts.error(e) }
}

// Mouse drag: drop on an item to go before it, or on a day's list to go to its end. Within today a carried item keeps
// its day (only its place changes); dropped on another day it moves there.
const dragging = ref<Item | null>(null)
const over = ref<string | null>(null)
function dropOn(day: string | null, groupKey: string, target?: Item) {
  const it = dragging.value
  dragging.value = null
  over.value = null
  if (!it || it.id === target?.id) return
  const sameGroup = (groupKey === 'today' && (it.day ?? '') <= (data.value?.today ?? '') && !!it.day) || (groupKey !== 'today' && it.day === day)
  const body = { ...(sameGroup ? {} : { day }), ...(target ? { beforeId: target.id } : {}) }
  void move(it, body, sameGroup ? t('quickList.reorderedPlain', { title: it.title }) : t('quickList.movedTo', { title: it.title, where: whereLabel(day) }))
}
const zone = (key: string, day: string | null) => ({
  onDragover: (e: DragEvent) => { if (dragging.value) { e.preventDefault(); over.value = key } },
  onDragleave: () => { if (over.value === key) over.value = null },
  onDrop: (e: DragEvent) => { e.preventDefault(); dropOn(day, key) },
})
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-quick">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <h2 id="h-quick" class="card-title mr-auto">{{ t('quickList.title') }}</h2>
        <button type="button" class="btn btn-ghost btn-sm" :aria-expanded="more" aria-controls="quick-more" @click="toggleMore">{{ t('quickList.more') }}</button>
        <NuxtLink to="/quick-list/done" class="btn btn-ghost btn-sm">{{ t('quickList.history') }}</NuxtLink>
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>

      <form class="flex flex-col gap-2" :aria-busy="adding || undefined" @submit.prevent="add">
        <div class="flex gap-2">
          <label class="sr-only" for="quick-new">{{ t('quickList.addLabel') }}</label>
          <input id="quick-new" v-model="title" maxlength="300" :readonly="adding" class="input input-sm flex-1 min-w-0" :placeholder="t('quickList.addPlaceholder')" autocomplete="off">
          <button class="btn btn-primary btn-sm gap-1" :aria-label="t('quickList.add')" :disabled="adding"><AppIcon name="plus" :size="16" /><span class="max-sm:hidden">{{ t('quickList.add') }}</span></button>
        </div>
        <fieldset v-if="more" id="quick-more" class="border border-[var(--line)] rounded-box p-3" :disabled="adding"><QuickItemFields v-model="extra" with-repeat /></fieldset>
      </form>

      <LoadError v-if="error" @retry="refresh()" />
      <template v-else-if="data">
        <div v-if="data.decide.length" class="rounded-box border border-[var(--line)] p-3" role="group" aria-labelledby="h-decide-quick">
          <h3 id="h-decide-quick" class="font-semibold">{{ t('quickList.decide') }} <span class="badge badge-sm num">{{ data.decide.length }}</span></h3>
          <p class="text-meta muted">{{ t('quickList.decideHelp') }}</p>
          <ul class="rows">
            <QuickItem v-for="it in data.decide" :key="`${it.id}-${it.version}`" :item="it" :today="data.today" decide @move="toDay" @remove="remove" @toggle="toggle" />
          </ul>
        </div>

        <div :class="{ 'outline outline-2 outline-dashed outline-[var(--focus)] rounded-box': over === 'today' }" v-bind="zone('today', data.today)">
          <p v-if="!todayGroup?.items.length" class="text-sm muted">{{ t('quickList.emptyToday') }}</p>
          <ul v-else-if="openToday.length" id="quick-today" class="rows" :aria-label="t('quickList.to.today')">
            <QuickItem
              v-for="it in shownToday" :key="`${it.id}-${it.version}`" :item="it" :today="data.today"
              @toggle="toggle" @move="toDay" @reorder="(i, d) => reorder(todayGroup!.items, i, d)" @save="save" @stop="stop" @convert="convert" @remove="remove"
              @dragstart="dragging = $event" @dragend="dragging = null; over = null" @dragover.prevent @drop.prevent.stop="dropOn(data.today, 'today', it)"
            />
          </ul>
          <button v-if="openToday.length > TODAY_SHOWN" type="button" class="btn btn-ghost btn-sm mt-1" :aria-expanded="allToday" aria-controls="quick-today" @click="allToday = !allToday">
            {{ allToday ? t('quickList.showLess') : t('quickList.showMore', { n: openToday.length - TODAY_SHOWN }, openToday.length - TODAY_SHOWN) }}
          </button>
          <details v-if="doneToday.length" class="mt-1">
            <summary class="disclosure cursor-pointer font-semibold py-1 text-sm">{{ t('quickList.doneToday') }} <span class="badge badge-sm num">{{ doneToday.length }}</span></summary>
            <ul class="rows">
              <QuickItem v-for="it in doneToday" :key="`${it.id}-${it.version}`" :item="it" :today="data.today" @toggle="toggle" @move="toDay" @save="save" @stop="stop" @convert="convert" @remove="remove" />
            </ul>
          </details>
        </div>

        <details v-for="g in ahead" :key="g.day" class="rounded-box" :class="{ 'outline outline-2 outline-dashed outline-[var(--focus)]': over === g.day }" v-bind="zone(g.day, g.day)">
          <summary class="disclosure cursor-pointer font-semibold py-1 text-sm">{{ dayName(g.day) }} <span class="badge badge-sm num">{{ g.items.length + g.upcoming.length }}</span></summary>
          <ul class="rows">
            <QuickItem
              v-for="it in g.items" :key="`${it.id}-${it.version}`" :item="it" :today="data.today"
              @toggle="toggle" @move="toDay" @reorder="(i, d) => reorder(g.items, i, d)" @save="save" @stop="stop" @convert="convert" @remove="remove"
              @dragstart="dragging = $event" @dragend="dragging = null; over = null" @dragover.prevent @drop.prevent.stop="dropOn(g.day, g.day, it)"
            />
            <li v-for="u in g.upcoming" :key="`up-${u.seriesId}`" class="py-2 pl-7 text-sm muted">↻ {{ u.title }} <span class="text-meta">· {{ t('quickList.upcoming') }}</span></li>
          </ul>
        </details>
        <details v-if="data.later.length" class="rounded-box">
          <summary class="disclosure cursor-pointer font-semibold py-1 text-sm">{{ t('quickList.later') }} <span class="badge badge-sm num">{{ data.later.length }}</span></summary>
          <ul class="rows">
            <QuickItem v-for="it in data.later" :key="`${it.id}-${it.version}`" :item="it" :today="data.today" @toggle="toggle" @move="toDay" @reorder="(i, d) => reorder(data!.later, i, d)" @save="save" @stop="stop" @convert="convert" @remove="remove" />
          </ul>
        </details>
        <details class="rounded-box" :class="{ 'outline outline-2 outline-dashed outline-[var(--focus)]': over === 'none' }" v-bind="zone('none', null)">
          <summary class="disclosure cursor-pointer font-semibold py-1 text-sm">{{ t('quickList.to.noDay') }} <span class="badge badge-sm num">{{ data.noDay.length }}</span></summary>
          <p v-if="!data.noDay.length" class="text-sm muted">{{ t('quickList.emptyNoDay') }}</p>
          <ul v-else class="rows">
            <QuickItem
              v-for="it in data.noDay" :key="`${it.id}-${it.version}`" :item="it" :today="data.today"
              @toggle="toggle" @move="toDay" @reorder="(i, d) => reorder(data!.noDay, i, d)" @save="save" @stop="stop" @convert="convert" @remove="remove"
              @dragstart="dragging = $event" @dragend="dragging = null; over = null" @dragover.prevent @drop.prevent.stop="dropOn(null, 'none', it)"
            />
          </ul>
        </details>
      </template>
    </div>
  </section>
</template>
