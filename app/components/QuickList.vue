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
const { data, refresh, error } = useRead<List>('/api/v1/quick-list')
const announce = ref('')
const title = ref('')
const more = ref(false)
const extra = reactive<QuickDraft>({ title: '', day: '', note: '', clientId: '', projectId: '', goalId: '', repeat: null })
const todayGroup = computed(() => data.value?.days[0])
// Today shows all its open items (on Today the list scrolls inside its card) and what was done today folded.
const openToday = computed(() => todayGroup.value?.items.filter(x => x.status === 'open') ?? [])
const doneToday = computed(() => todayGroup.value?.items.filter(x => x.status !== 'open') ?? [])
const ahead = computed(() => (data.value?.days.slice(1) ?? []).filter(d => d.items.length || d.upcoming.length))
const dayName = (d: string) => formatLongDay(d, locale.value)
const whereLabel = (day: string | null) => !day ? t('quickList.to.noDay') : day === data.value?.today ? t('quickList.to.today') : dayName(day)

async function after(id: string, message: string) {
  await refresh()
  announce.value = message
  await nextTick()
  const el = document.getElementById(`qi-${id}`)
  if (!el) return
  // Moved into a folded day: unfold it so focus can stay on the item.
  const folded = el.closest('details')
  if (folded && !folded.open) folded.open = true
  // It opens over a moment, and what it holds takes no focus until the browser has drawn it, which is not always the same
  // number of frames: tried again on each one until it does, unless the person has gone somewhere else meanwhile.
  const from = document.activeElement
  const waiting = () => document.activeElement !== el && [from, document.body].includes(document.activeElement)
  el.focus()
  for (let frame = 0; frame < 30 && waiting(); frame++) {
    await new Promise(requestAnimationFrame)
    if (waiting()) el.focus()
  }
}
// One add at a time: while a request is out the text is read-only and the options locked (what is typed then cannot
// be lost when the form resets), Enter and the button do nothing; on an error everything stays.
const adding = ref(false)
const newBox = ref<HTMLInputElement>()
async function add() {
  const name = title.value.trim()
  if (!name || adding.value) return
  adding.value = true
  // Whether this add came from the dialog is fixed now: nothing opened meanwhile can change it.
  const fromDialog = more.value
  const day = fromDialog ? (extra.day || null) : data.value?.today
  try {
    const made = await $fetch<{ id: string }>('/api/v1/quick-items' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { title: name, day, ...(fromDialog ? { note: extra.note || null, clientId: extra.clientId || null, projectId: extra.projectId || null, goalId: extra.goalId || null, repeat: extra.repeat } : {}) } })
    title.value = ''
    adding.value = false
    if (fromDialog) closeMore()
    // Added with the button (or the focus was lost while it was disabled): back to the box for the next one, unless
    // the person has moved somewhere else meanwhile.
    else if (!document.activeElement || document.activeElement === document.body || document.activeElement === newBox.value || newBox.value?.form?.contains(document.activeElement)) newBox.value?.focus({ preventScroll: true })
    await refresh()
    // What I just added is never hidden behind a folded day or the bottom of the list's scroll area: the list scrolls
    // (only the list, never the page) to show its row, and the focus stays in the box for the next one.
    announce.value = t('quickList.added', { title: name, where: whereLabel(day ?? null) })
    await nextTick()
    reveal(made.id)
  }
  catch (e) { toasts.error(e) }
  finally { adding.value = false }
}
// «Afegeix amb detalls…» opens a dialog with the day, note, links and repetition, so the card keeps its size on Today
// (owner, 2026-12-07). What is typed in the box goes with it; «Cancel·la» drops the details and keeps the text, so the
// box always adds just a title for today. While an add is out the dialog cannot be closed; on an error it stays.
const moreDialog = ref<HTMLDialogElement>()
const moreButton = ref<HTMLButtonElement>()
// Whether the list has more below its scroll area's edge on Today («Més a sota», outside the rows; the list itself is
// real lists a screen reader walks, so this line is only for the eyes). From the scroll position, so folded days,
// «show more» and a half-hidden row all count.
const scroller = ref<HTMLElement>()
const scrollerIn = ref<HTMLElement>()
const below = ref(false)
function countBelow() {
  const s = scroller.value
  below.value = !!s && s.scrollHeight - s.scrollTop - s.clientHeight > 4
}
let watcher: ResizeObserver | undefined
onMounted(() => {
  watcher = new ResizeObserver(() => countBelow())
  if (scroller.value) watcher.observe(scroller.value)
  if (scrollerIn.value) watcher.observe(scrollerIn.value)
})
watch(scrollerIn, (el) => { if (el) watcher?.observe(el) })
onBeforeUnmount(() => watcher?.disconnect())
function reveal(id: string) {
  const row = document.getElementById(`qi-${id}`)?.closest('li')
  if (!row) return
  const folded = row.closest('details')
  if (folded && !folded.open) folded.open = true
  const s = scroller.value
  const reduce = reducedMotion()
  // Scroll only as far as the new row needs (16 px clear of the edge, off the «more below» line), so the rest of the list
  // stays where it was.
  let glides = false
  if (s && s.scrollHeight > s.clientHeight) {
    const r = row.getBoundingClientRect()
    const box = s.getBoundingClientRect()
    const delta = r.bottom > box.bottom - 16 ? r.bottom - box.bottom + 16 : r.top < box.top + 16 ? r.top - box.top - 16 : 0
    if (delta && reduce) s.scrollBy({ top: delta })
    else if (delta) {
      // It glides there so the eye can follow; a long way jumps most of it and glides the last 48 px, so no run of rows
      // rushes past.
      const near = Math.abs(delta) > s.clientHeight * 0.5 ? delta - Math.sign(delta) * 48 : 0
      if (near) s.scrollBy({ top: near })
      s.scrollBy({ top: delta - near, behavior: 'smooth' })
      glides = true
    }
  }
  // A row the list glides to only takes the tint, once the list is still: rising as well would move the words the eye is
  // following. Off once the tint has faded; with reduced motion (no animation) a still outline marks it for 2 s instead.
  const mark = glides ? 'quick-new-tint' : 'quick-new'
  const show = () => {
    row.classList.add(mark)
    const off = () => row.classList.remove(mark)
    if (reduce) setTimeout(off, 2000)
    else row.addEventListener('animationend', e => { if (e.target === row && e.animationName === 'quick-new-tint') off() })
  }
  if (!glides || !s) return show()
  let shown = false
  const once = () => { if (!shown) { shown = true; show() } }
  s.addEventListener('scrollend', once, { once: true })
  setTimeout(once, 400) // where there is no scrollend
}
function resetExtra() { Object.assign(extra, { title: '', day: data.value?.today ?? '', note: '', clientId: '', projectId: '', goalId: '', repeat: null }) }
async function toggleMore() {
  if (adding.value) return
  resetExtra()
  more.value = true
  await nextTick()
  moreDialog.value?.showModal()
}
function closeMore() { if (!adding.value) moreDialog.value?.close() }
function onMoreCancel(e: Event) { if (adding.value) e.preventDefault() }
function onMoreClosed() {
  more.value = false
  resetExtra()
  moreButton.value?.focus()
}
// Ticked today, a row folds away where it is and the focus goes to the next one (v0.46.0): «Fet avui» stays folded and
// only counts one more. Shown at once; the server is told behind it.
const folding = ref(false)
async function toggle(it: Item) {
  const done = it.status === 'open'
  const now = openToday.value, at = now.findIndex(x => x.id === it.id)
  const leaves = done && at >= 0
  try {
    const saved = $fetch(`/api/v1/quick-items/${it.id}/${done ? 'done' : 'undo'}` as string, { method: 'POST', body: { version: it.version } })
    if (leaves) {
      const had = document.activeElement?.id === `qi-${it.id}`
      const next = now[at + 1] ?? now[at - 1]
      folding.value = true
      data.value = { ...data.value!, days: data.value!.days.map((d, i) => (i ? d : { ...d, items: d.items.map(x => (x.id === it.id ? { ...x, status: 'done' as const } : x)) })) }
      await nextTick()
      if (had) document.getElementById(next ? `qi-${next.id}` : 'quick-new')?.focus({ preventScroll: true })
    }
    await saved
    if (!leaves) return await after(it.id, t(done ? 'quickList.markedDone' : 'quickList.reopened', { title: it.title }))
    announce.value = t('quickList.markedDone', { title: it.title })
    await refresh()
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
        <NuxtLink to="/quick-list/done" class="btn btn-ghost btn-sm">{{ t('quickList.history') }}</NuxtLink>
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>

      <form class="flex flex-col gap-2" :aria-busy="adding || undefined" @submit.prevent="add">
        <div class="flex flex-wrap gap-2">
          <label class="sr-only" for="quick-new">{{ t('quickList.addLabel') }}</label>
          <input id="quick-new" ref="newBox" v-model="title" maxlength="300" :readonly="adding" class="input input-sm flex-1 min-w-0" :placeholder="t('quickList.addPlaceholder')" autocomplete="off">
          <button class="btn btn-primary btn-sm gap-1" :aria-label="t('quickList.add')" :disabled="adding"><AppIcon name="plus" :size="16" /><span class="max-sm:hidden">{{ t('quickList.add') }}</span></button>
          <span class="basis-full h-0 -mt-2 sm:hidden" aria-hidden="true" />
          <button ref="moreButton" type="button" class="btn btn-sm gap-1.5" aria-haspopup="dialog" :aria-label="t('quickList.more')" :disabled="adding" @click="toggleMore"><AppIcon name="sliders" :size="16" />{{ t('quickList.details') }}</button>
        </div>
      </form>
      <Teleport to="body">
        <dialog ref="moreDialog" class="modal" aria-labelledby="quick-more-title" @cancel="onMoreCancel" @close="onMoreClosed">
          <form v-if="more" id="quick-more" class="modal-box flex flex-col gap-4 max-w-xl" :aria-busy="adding || undefined" @submit.prevent="add">
            <h2 id="quick-more-title" class="section-title">{{ t('quickList.addWithOptions') }}</h2>
            <label class="form-control"><span class="label">{{ t('quickList.what') }}</span><input v-model="title" required maxlength="300" :readonly="adding" class="input input-sm w-full" autocomplete="off"></label>
            <fieldset :disabled="adding"><QuickItemFields v-model="extra" with-repeat /></fieldset>
            <div class="modal-action mt-0">
              <button type="button" class="btn btn-ghost btn-sm" :disabled="adding" @click="closeMore">{{ t('common.cancel') }}</button>
              <button class="btn btn-primary btn-sm gap-1" :disabled="adding"><AppIcon name="plus" :size="16" />{{ adding ? t('quickList.adding') : t('quickList.add') }}</button>
            </div>
          </form>
        </dialog>
      </Teleport>

      <div ref="scroller" class="quick-scroll" role="group" aria-labelledby="h-quick" tabindex="-1" @scroll.passive="countBelow">
      <div ref="scrollerIn" class="quick-scroll-in">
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
          <!-- Only a tick folds a row: any other reading replaces the rows in place. -->
          <TransitionGroup v-else id="quick-today" tag="ul" name="fold" :css="folding" class="rows" :aria-label="t('quickList.to.today')" @before-leave="foldRow" @after-leave="folding = false">
            <QuickItem
              v-for="it in openToday" :key="`${it.id}-${it.version}`" :item="it" :today="data.today"
              @toggle="toggle" @move="toDay" @reorder="(i, d) => reorder(todayGroup!.items, i, d)" @save="save" @stop="stop" @convert="convert" @remove="remove"
              @dragstart="dragging = $event" @dragend="dragging = null; over = null" @dragover.prevent @drop.prevent.stop="dropOn(data.today, 'today', it)"
            />
          </TransitionGroup>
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
      </div>
      <p v-if="below" class="quick-below text-xs" aria-hidden="true"><AppIcon name="right" :size="12" class="rotate-90" />{{ t('quickList.moreBelow') }}</p>
    </div>
  </section>
</template>
