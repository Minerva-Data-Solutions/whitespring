<script setup lang="ts">
// In-app notifications. Messages are composed from i18n by kind; the server only stores the resource's name.
interface Notice { id: string, kind: string, title: string, path: string, readAt: string | null, createdAt: string, /** Who did it (the team's bell only); null or absent = nobody: the company's logo. */ actor?: { name: string, kind: 'person' | 'agent' | 'client' } | null }

// `base`: /api/v1/me for the team, /api/v1/portal for client users (portal-client 05).
const props = withDefaults(defineProps<{ base?: string, logo?: string | null }>(), { base: '/api/v1/me' })
const { t } = useI18n()
const me = useMe()
const route = useRoute()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const bell = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)

// v0.36.3: «Recents» or «No llegits primer», remembered per person in this browser like the app's other view choices
// (usePersistedRef). The API orders (`order`), the bell only asks.
const chosen = usePersistedRef<string>(`notify.order.${me.value?.id ?? 'anon'}`, 'recent')
const order = computed<NoticeOrder>({
  get: () => (NOTICE_ORDERS as readonly string[]).includes(chosen.value) ? chosen.value as NoticeOrder : 'recent',
  set: (v) => { chosen.value = v },
})
const [{ data: list, refresh: relist }, { data: counted, refresh: recount }] = await Promise.all([
  useRead<Notice[]>(`${props.base}/notifications`, { query: computed(() => ({ limit: 30, order: order.value })), default: () => [] }),
  // The number is the server's total, not what is unread in this page of 30: it is the same count a push puts on the
  // app icon. Kept when a refresh fails, so a lost connection does not clear the badge. Shared with the phone menu.
  useRead<{ unread: number }>(`${props.base}/notifications/unread-count`),
])
const { unread, summon } = useNotificationBell()
if (counted.value) unread.value = counted.value.unread
watch(counted, (c) => { if (c) unread.value = c.unread })
// A notice that arrives while the page is open gives the bell one short ring.
const ringing = ref(false)
watch(unread, (now, before) => { if (now > before) ringing.value = true })
const refresh = () => Promise.all([relist(), recount()])
// Unread first: the read ones follow under «Ja llegits» (two lists, so each is a plain list for a screen reader).
const groups = computed(() => {
  if (order.value !== 'unread_first') return [{ key: 'all', label: '', items: list.value }]
  const seen = list.value.filter(n => n.readAt)
  // The unread list stays even when empty: its last row leaves with the same motion as the others.
  return [
    { key: 'unread', label: '', items: list.value.filter(n => !n.readAt) },
    ...(seen.length ? [{ key: 'read', label: t('notify.read'), items: seen }] : []),
  ]
})

// The panel shows because `open` says so, never because the button has focus: Safari on iOS and macOS does not focus
// a button that is tapped or clicked, and DaisyUI's dropdown hid its content then (v0.36.3). So it closes on its own
// terms: a tap or click outside, Esc (focus back on the bell), or focus moving elsewhere with the keyboard.
function toggle() {
  open.value = !open.value
  if (open.value) void refresh()
}
function close(focusBell = false) {
  if (!open.value) return
  open.value = false
  if (focusBell) bell.value?.focus()
}
const onPointer = (ev: PointerEvent) => { if (!root.value?.contains(ev.target as Node)) close() }
const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !document.querySelector('dialog[open]')) close(true) }
const onFocusOut = (ev: FocusEvent) => { const to = ev.relatedTarget as Node | null; if (to && !root.value?.contains(to)) close() }
// Listening only while it is open.
function listen(on: boolean) {
  const act = on ? 'addEventListener' : 'removeEventListener'
  document[act]('pointerdown', onPointer as EventListener, true)
  window[act]('keydown', onKey as EventListener)
}
watch(open, on => import.meta.client && listen(on))
watch(() => route.fullPath, () => close())
// The phone menu's «Avisos»: open, and take focus into the panel (the menu that had it has just closed).
watch(summon, async () => {
  open.value = true
  void refresh()
  await nextTick()
  panel.value?.querySelector<HTMLElement>('button')?.focus()
})

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => refresh(), 60_000) })
// The installed app's icon carries the same number (installable-app OR-3); signing out takes it away.
watch(unread, n => setAppBadge(n), { immediate: import.meta.client })
onBeforeUnmount(() => {
  clearInterval(timer)
  listen(false)
  setAppBadge(0)
})

// Read here at once and told to the server behind it (v0.46.0); what the server then says is what stays.
async function read(ids: string[] | 'all') {
  const now = new Date().toISOString()
  const gone = (n: Notice) => !n.readAt && (ids === 'all' || ids.includes(n.id))
  unread.value = ids === 'all' ? 0 : Math.max(0, unread.value - list.value.filter(gone).length)
  list.value = list.value.map(n => (gone(n) ? { ...n, readAt: now } : n))
  await $fetch<unknown>(`${props.base}/notifications/read` as string, { method: 'POST', body: ids === 'all' ? { all: true } : { ids } }).catch(() => {})
  await refresh()
}
async function go(n: Notice) {
  open.value = false
  if (!n.readAt) void read([n.id])
  await navigateTo(n.path)
}
const router = useRouter()
// v0.38.0: one notice read without opening it, from its ✓ or (touch only) a swipe left past 80 px. The team's bell
// only: the portal keeps its plain list. Under «No llegits primer» the row folds away where it is (v0.46.0) and the
// focus goes to the next one's ✓, never down to «Ja llegits»; under «Recents» the row stays and only loses its dot.
const canMark = computed(() => props.base === '/api/v1/me')
async function markRead(n: Notice) {
  const focused = !!document.activeElement?.closest(`[data-notice-row="${n.id}"]`)
  const waiting = list.value.filter(x => !x.readAt)
  const at = waiting.findIndex(x => x.id === n.id)
  const next = order.value === 'unread_first' ? waiting[at + 1] ?? waiting[at - 1] : null
  const saved = read([n.id])
  if (focused) {
    await nextTick()
    const target = order.value !== 'unread_first' ? `[data-notice="${n.id}"]` : next ? `[data-mark="${next.id}"]` : '[aria-pressed="true"]'
    panel.value?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
  }
  await saved
}
const SWIPE_PX = 80
const swipe = reactive<{ id: string | null, x0: number, y0: number, dx: number, moved: boolean }>({ id: null, x0: 0, y0: 0, dx: 0, moved: false })
function swipeStart(ev: PointerEvent, n: Notice) {
  if (ev.pointerType !== 'touch' || !canMark.value || n.readAt) return
  Object.assign(swipe, { id: n.id, x0: ev.clientX, y0: ev.clientY, dx: 0, moved: false })
}
function swipeMove(ev: PointerEvent) {
  if (!swipe.id) return
  const dx = ev.clientX - swipe.x0
  // A mostly vertical drag is the list scrolling, not a swipe.
  if (!swipe.moved && Math.abs(ev.clientY - swipe.y0) > Math.abs(dx)) { swipe.id = null; return }
  swipe.moved ||= Math.abs(dx) > 8
  swipe.dx = Math.min(0, dx)
}
function swipeEnd(n: Notice) {
  if (swipe.id !== n.id) return
  const past = swipe.dx < -SWIPE_PX
  swipe.id = null
  swipe.dx = 0
  if (past) void markRead(n)
}
// A swipe that ends on the row is not a tap that opens it.
function tap(n: Notice) {
  if (swipe.moved) { swipe.moved = false; return }
  void go(n)
}
const readAll = () => read('all')
const text = (n: Notice) => t(`notify.${n.kind}`, { title: n.title })
// The name behind the avatar, or that nobody did it; the portal says neither (its notices come from the company).
const byline = (n: Notice) => (n.actor === undefined ? '' : `${n.actor?.name ?? t('notify.automatic')} · `)
const { when } = useFormat()
const uid = useId()
</script>

<template>
  <div ref="root" class="relative" @focusout="onFocusOut">
    <button ref="bell" type="button" class="btn btn-sm btn-square indicator" :aria-expanded="open" :aria-controls="`${uid}-panel`" @click="toggle">
      <span class="sr-only">{{ t('notify.open') }}</span>
      <AppIcon name="bell" :size="18" :class="{ 'bell-ring': ringing }" @animationend="ringing = false" />
      <span v-if="unread" class="indicator-item badge badge-xs bg-[var(--tone-rose)] text-base-content num">{{ unread }}<span class="sr-only"> {{ t('notify.unread') }}</span></span>
    </button>
    <!-- A phone gets a sheet the width of the screen, under the header and above the tab bar. -->
    <div
      v-if="open" :id="`${uid}-panel`" ref="panel" data-notice-panel
      class="absolute right-0 top-full z-40 mt-2 w-96 max-w-[90vw] card raised bg-base-100 max-sm:fixed max-sm:inset-x-4 max-sm:top-[4.5rem] max-sm:mt-0 max-sm:w-auto max-sm:max-w-none max-sm:max-h-[calc(100dvh-9rem-env(safe-area-inset-bottom))]"
    >
      <div class="card-body p-2 gap-1 min-h-0">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1">
          <span class="font-bold mr-auto">{{ t('notify.title') }}</span>
          <button v-if="unread" type="button" class="btn btn-ghost btn-sm" @click="readAll">{{ t('notify.markAll') }}</button>
        </div>
        <!-- The chosen order carries a check, not only a tint (in a dark theme the tint alone is faint). -->
        <div class="px-2 pb-1">
          <div class="join" role="group" :aria-label="t('notify.order')">
            <button v-for="o in NOTICE_ORDERS" :key="o" type="button" class="btn btn-xs join-item gap-1" :class="{ 'pick-on': order === o }" :aria-pressed="order === o" @click="order = o"><AppIcon v-if="order === o" name="check" :size="12" />{{ t(`notify.orders.${o}`) }}</button>
          </div>
        </div>
        <p v-if="!list.length" class="text-sm muted px-2 py-3">{{ t('notify.empty') }}</p>
        <div v-else class="min-h-0 overflow-y-auto sm:max-h-96">
          <template v-for="g in groups" :key="g.key">
            <p v-if="g.label" :id="`${uid}-${g.key}`" class="px-2 pt-3 pb-1 text-xs font-semibold muted border-t border-[var(--line)] mt-1">{{ g.label }}</p>
            <TransitionGroup tag="ul" name="fold" :aria-labelledby="g.label ? `${uid}-${g.key}` : undefined" :data-notice-group="g.key" @before-leave="foldRow">
              <li
                v-for="n in g.items" :key="n.id" :data-notice-row="n.id" class="flex items-stretch gap-1 notice-row" :class="{ 'notice-held': swipe.id === n.id }"
                :style="swipe.id === n.id && swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined"
                @pointerdown="swipeStart($event, n)" @pointermove="swipeMove" @pointerup="swipeEnd(n)" @pointercancel="swipe.id = null; swipe.dx = 0"
              >
                <button type="button" :data-notice="n.id" class="flex-1 min-w-0 text-left px-2 py-2.5 rounded-field hover:bg-base-200 focus-visible:bg-base-200 flex gap-2.5" @pointerenter="warmPage(router.resolve(n.path))" @click="tap(n)">
                  <span class="relative self-start shrink-0">
                    <AvatarDot v-if="n.actor" :name="n.actor.name" :agent="n.actor.kind === 'agent'" size="md" />
                    <CompanyDot v-else :logo="logo" />
                    <span class="notice-dot absolute -top-0.5 -right-0.5 size-3 rounded-full bg-primary border-2 border-base-100" :class="{ 'notice-seen': n.readAt }" :aria-label="n.readAt ? undefined : t('notify.unread')" />
                  </span>
                  <span class="flex-1 min-w-0">
                    <span class="block text-sm" :class="{ 'font-semibold': !n.readAt }">{{ text(n) }}</span>
                    <span class="block text-meta muted">{{ byline(n) }}{{ when(n.createdAt) }}</span>
                  </span>
                </button>
                <button
                  v-if="canMark && !n.readAt" type="button" :data-mark="n.id" class="btn btn-ghost btn-square min-h-11 min-w-11 self-center shrink-0"
                  :title="t('notify.markOne')" :aria-label="`${t('notify.markOne')}: ${text(n)}`" @click="markRead(n)"
                >
                  <AppIcon name="check" :size="16" />
                </button>
              </li>
            </TransitionGroup>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
