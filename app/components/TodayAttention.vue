<script setup lang="ts">
// «Necessita atenció» on Today: a button in the page header with how many things wait on me, opening a panel with them
// in the server's order (proposals and new requests, then blocked work). It is a short daily round, so it no longer
// takes a card beside «Ara» (owner, 2026-12-07). A disclosure like «Més accions», not a menu: opening it puts the focus
// on the first action; ↑↓, Home and End move between actions; Esc or «Tanca» closes it and gives the focus back; a
// click outside or the focus leaving closes it too. v0.30.0: my projects off track first, at risk with the proposals;
// projects at risk beyond the five go to the portfolio.
import type { TodayAttention } from '~/utils/today'
const props = defineProps<{ items: TodayAttention[], total: number, atRisk?: number }>()
const { t } = useI18n()
const { sheetLink } = useTaskSheet()

const open = ref(false)
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const place = ref<Record<string, string>>({})

const icon = { project_health: 'projects', prepare_project: 'projects', proposal: 'proposal', request: 'inbox', blocked: 'warn' } as const
const link = (x: TodayAttention) => (x.kind === 'project_health' ? `/projects/${x.id}?tab=tracking` : x.kind === 'prepare_project' ? `/projects/${x.id}/prepare` : x.kind === 'proposal' ? `/proposals/${x.id}` : x.kind === 'request' ? `/requests/${x.id}` : sheetLink(x.id))
// A project's line says its level in words (high = off track) and its most serious signal; never amounts.
const why = (x: TodayAttention) => (x.kind === 'project_health'
  ? [t(`health.level.${x.severity === 'high' ? 'off_track' : 'at_risk'}`), x.signal ? t(`health.signal.${x.signal}`) : null].filter(Boolean).join(' · ')
  : [t(`today.att.why.${x.kind}`), x.projectName].filter(Boolean).join(' · '))
const shownAtRisk = computed(() => props.items.filter(x => x.kind === 'project_health').length)
const restAtRisk = computed(() => Math.max(0, (props.atRisk ?? 0) - shownAtRisk.value))
const restOther = computed(() => Math.max(0, props.total - (props.atRisk ?? 0) - (props.items.length - shownAtRisk.value)))
const summary = computed(() => {
  const by = new Map<string, number>()
  for (const x of props.items) by.set(x.kind, (by.get(x.kind) ?? 0) + 1)
  return [...by].map(([k, n]) => t(`today.att.kindCount.${k}`, { n }, n)).join(', ')
})
// The badge takes the tone of the most pressing item (an answer owed is «mid», blocked work «low»); the button's name
// says what they are in words, so the colour is never the only cue.
const tone = computed(() => (props.items.some(x => x.severity === 'high') ? 'high' : props.items.some(x => x.severity === 'mid') ? 'mid' : 'low'))
// Which edges of the list have more rows past them (a thin shadow there), and how many rows are still below the fold
// («N més a sota», under the list, outside the rows).
const list = ref<HTMLElement>()
const edges = ref({ up: false, down: false })
const below = ref(0)
function onListScroll() {
  const l = list.value
  if (!l) { edges.value = { up: false, down: false }; below.value = 0; return }
  edges.value = { up: l.scrollTop > 2, down: l.scrollTop + l.clientHeight < l.scrollHeight - 2 }
  const edge = l.getBoundingClientRect().bottom - 4
  below.value = [...l.children].filter(c => c.getBoundingClientRect().bottom > edge).length
}
const actions = () => [...(panel.value?.querySelectorAll<HTMLElement>('[data-att-action]') ?? [])]

// Under the button, inside the content column (never over the sidebar), and never taller than the room left above the
// phone's tab bar: only the list scrolls, the heading and «Tanca» stay. Above the button when there is more room there;
// and when neither side holds the heading and two rows (a phone held sideways), the panel leaves the button and takes
// the whole room between the bars. Measured again on resize, scroll and the visual viewport's changes (zoom, keyboard).
const ROOMY = 232
function measure() {
  void nextTick(onListScroll)
  const r = button.value?.getBoundingClientRect()
  if (!r) return
  const room = overlayRoom(root.value ?? null)
  const below = room.bottom - r.bottom - 6
  const above = r.top - 6 - room.top
  if (Math.max(below, above) < ROOMY) {
    const width = Math.min(416, room.right - room.left)
    place.value = { position: 'fixed', top: `${room.top}px`, left: `${room.left + (room.right - room.left - width) / 2}px`, width: `${width}px`, maxHeight: `${Math.max(0, room.bottom - room.top)}px`, marginTop: '0' }
    return
  }
  const { left, width } = overlayAlign(r, room, 416)
  const up = below < ROOMY && above > below
  place.value = { left: `${left}px`, width: `${width}px`, maxHeight: `${Math.floor(Math.max(0, up ? above : below))}px`, ...(up ? { top: 'auto', bottom: 'calc(100% + 0.375rem)', marginTop: '0' } : {}) }
}
function show() {
  measure()
  open.value = true
  void nextTick(() => { (actions()[0] ?? panel.value)?.focus(); onListScroll() })
}
// The focus coming back to the button from the keyboard (Maj+Tab from the panel) closes it: the panel may cover the
// button on a short screen. A click on the button toggles it as usual.
let pressing = false
function onButtonFocus() {
  const byPointer = pressing
  pressing = false
  if (open.value && !byPointer) open.value = false
}
function close(focus = true) {
  open.value = false
  if (focus) button.value?.focus()
}
function onKey(e: KeyboardEvent) {
  if (!open.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    close()
    return
  }
  // The arrows only move between the items' actions; on the button, «Tanca» or anything else they do what they do.
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const all = actions()
  const i = all.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  e.preventDefault()
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length
  all[next]?.focus()
}
// Tab or Maj+Tab out of it closes it, once the focus has settled somewhere else on the page (not when the window loses
// it); a click outside is handled by `onOutside`, since the focus may not move on one.
function onLeave() {
  requestAnimationFrame(() => {
    const a = document.activeElement
    if (open.value && a && a !== document.body && !root.value?.contains(a)) open.value = false
  })
}
// A click outside: the panel goes; if the focus was in it and the click lands on nothing that takes the focus, the
// focus goes back to the button (without scrolling the page) rather than to the page itself.
function onOutside(e: PointerEvent) {
  if (root.value?.contains(e.target as Node)) return
  const had = !!panel.value?.contains(document.activeElement)
  open.value = false
  if (had) {
    requestAnimationFrame(() => {
      const a = document.activeElement
      if (!a || a === document.body) button.value?.focus({ preventScroll: true })
    })
  }
}
watch(open, (on) => {
  if (!import.meta.client) return
  if (on) {
    document.addEventListener('pointerdown', onOutside, true)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    window.visualViewport?.addEventListener('resize', measure)
    window.visualViewport?.addEventListener('scroll', measure)
  }
  else unlisten()
})
function unlisten() {
  document.removeEventListener('pointerdown', onOutside, true)
  window.removeEventListener('resize', measure)
  window.removeEventListener('scroll', measure, true)
  window.visualViewport?.removeEventListener('resize', measure)
  window.visualViewport?.removeEventListener('scroll', measure)
}
onBeforeUnmount(unlisten)
defineExpose({ show })
</script>

<template>
  <div ref="root" class="relative att-wrap" @keydown="onKey" @focusout="onLeave">
    <button
      ref="button" type="button" class="btn btn-sm gap-2 att-button" :class="open && 'btn-active'"
      :aria-expanded="open" aria-controls="today-att-panel" @pointerdown="pressing = true" @focus="onButtonFocus" @click="pressing = false; open ? close() : show()"
    >
      <AppIcon :name="total ? 'warn' : 'check'" :size="16" />
      <span>{{ t('today.att.title') }}</span>
      <span v-if="total" class="att-badge num" :class="`sev-${tone}`" aria-hidden="true">{{ total }}</span>
      <span class="sr-only">{{ total ? `${t('today.att.count', { n: total }, total)}: ${summary}` : t('today.att.none') }}</span>
    </button>
    <section
      v-if="open" id="today-att-panel" ref="panel" tabindex="-1" class="popover att-panel absolute z-30 mt-1.5 outline-none"
      :style="place" aria-labelledby="h-att" :aria-describedby="items.length ? 'att-summary' : undefined"
    >
      <header class="att-head">
        <div class="min-w-0">
          <h2 id="h-att" class="font-bold">{{ t('today.att.title') }} <span v-if="total" class="num font-normal">· {{ total }}</span></h2>
          <p v-if="items.length" id="att-summary" class="text-xs muted">{{ summary }}</p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm btn-square shrink-0" :title="t('common.close')" @click="close()">
          <AppIcon name="close" :size="16" /><span class="sr-only">{{ t('common.close') }}</span>
        </button>
      </header>
      <p v-if="!items.length" class="text-sm muted px-4 pb-4">{{ t('today.att.none') }}</p>
      <ol v-else ref="list" class="att-list" :class="{ 'more-up': edges.up, 'more-down': edges.down }" @scroll.passive="onListScroll" @focusin="onListScroll">
        <li v-for="x in items" :key="`${x.kind}-${x.id}`" :data-att="x.id" class="att-row" :class="`sev-${x.severity}`">
          <AppIcon :name="icon[x.kind]" :size="16" />
          <div class="min-w-0">
            <p class="font-semibold break-words">{{ x.title }}</p>
            <p :id="`att-why-${x.id}`" class="text-xs">{{ why(x) }}</p>
          </div>
          <NuxtLink
            data-att-action :to="link(x)" class="btn btn-sm" :aria-label="t(`today.att.actionOf.${x.kind}`, { title: x.title })"
            :aria-describedby="`att-why-${x.id}`" @click="close(false)"
          >{{ t(`today.att.action.${x.kind}`) }}</NuxtLink>
        </li>
      </ol>
      <p v-if="below" class="att-more text-xs" aria-hidden="true"><AppIcon name="right" :size="12" class="rotate-90" />{{ t('today.att.below', { n: below }, below) }}</p>
      <div v-if="restAtRisk || restOther" class="att-foot text-xs muted">
        <p v-if="restAtRisk">{{ t('today.att.atRiskBeyond', { n: restAtRisk }, restAtRisk) }}
          <NuxtLink data-att-action :to="{ path: '/projects', query: { tab: 'portfolio', owner: 'me' } }" class="link" @click="close(false)">{{ t('today.att.allAtRisk') }}</NuxtLink>
        </p>
        <p v-if="restOther">{{ t('today.att.beyond', { n: restOther }) }}
          <NuxtLink data-att-action to="/proposals" class="link" @click="close(false)">{{ t('today.att.allProposals') }}</NuxtLink> · <NuxtLink data-att-action :to="{ path: '/tasks', query: { involved: 'me', status: 'blocked', view: 'list' } }" class="link" @click="close(false)">{{ t('today.att.allBlocked') }}</NuxtLink>
        </p>
      </div>
    </section>
  </div>
</template>
