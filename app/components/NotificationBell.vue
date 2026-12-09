<script setup lang="ts">
// In-app notifications. Messages are composed from i18n by kind; the server only stores the resource's name.
interface Notice { id: string, kind: string, title: string, path: string, readAt: string | null, createdAt: string }

// `base`: /api/v1/me for the team, /api/v1/portal for client users (portal-client 05).
const props = withDefaults(defineProps<{ base?: string }>(), { base: '/api/v1/me' })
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
const { data: list, refresh: relist } = await useFetch<Notice[]>(`${props.base}/notifications`, { query: computed(() => ({ limit: 30, order: order.value })), default: () => [] })
// The number is the server's total, not what is unread in this page of 30: it is the same count a push puts on the
// app icon. Kept when a refresh fails, so a lost connection does not clear the badge. Shared with the phone menu.
const { data: counted, refresh: recount } = await useFetch<{ unread: number }>(`${props.base}/notifications/unread-count`)
const { unread, summon } = useNotificationBell()
if (counted.value) unread.value = counted.value.unread
watch(counted, (c) => { if (c) unread.value = c.unread })
const refresh = () => Promise.all([relist(), recount()])
// Unread first: the read ones follow under «Ja llegits» (two lists, so each is a plain list for a screen reader).
const groups = computed(() => {
  if (order.value !== 'unread_first') return [{ key: 'all', label: '', items: list.value }]
  return [
    { key: 'unread', label: '', items: list.value.filter(n => !n.readAt) },
    { key: 'read', label: t('notify.read'), items: list.value.filter(n => n.readAt) },
  ].filter(g => g.items.length)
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
watch(open, (on) => {
  if (!import.meta.client) return
  if (on) {
    document.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey)
  }
  else {
    document.removeEventListener('pointerdown', onPointer, true)
    window.removeEventListener('keydown', onKey)
  }
})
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
onBeforeUnmount(() => {
  clearInterval(timer)
  open.value = false
  document.removeEventListener('pointerdown', onPointer, true)
  window.removeEventListener('keydown', onKey)
})
// The installed app's icon carries the same number (installable-app OR-3); signing out takes it away.
watch(unread, n => setAppBadge(n), { immediate: import.meta.client })
onBeforeUnmount(() => setAppBadge(0))

async function go(n: Notice) {
  open.value = false
  if (!n.readAt) await $fetch<unknown>(`${props.base}/notifications/read` as string, { method: 'POST', body: { ids: [n.id] } }).catch(() => {})
  await refresh()
  await navigateTo(n.path)
}
async function readAll() {
  await $fetch<unknown>(`${props.base}/notifications/read` as string, { method: 'POST', body: { all: true } }).catch(() => {})
  await refresh()
}
const text = (n: Notice) => t(`notify.${n.kind}`, { title: n.title })
const { when } = useFormat()
const uid = useId()
</script>

<template>
  <div ref="root" class="relative" @focusout="onFocusOut">
    <button ref="bell" type="button" class="btn btn-sm btn-square indicator" :aria-expanded="open" :aria-controls="`${uid}-panel`" @click="toggle">
      <span class="sr-only">{{ t('notify.open') }}</span>
      <AppIcon name="bell" :size="18" />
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
            <button v-for="o in NOTICE_ORDERS" :key="o" type="button" class="btn btn-xs join-item gap-1" :class="{ 'pick-on': order === o }" :aria-pressed="order === o" @click="order = o"><AppIcon v-if="order === o" name="check" :size="12" />{{ t(o === 'recent' ? 'notify.orderRecent' : 'notify.orderUnreadFirst') }}</button>
          </div>
        </div>
        <p v-if="!list.length" class="text-sm muted px-2 py-3">{{ t('notify.empty') }}</p>
        <div v-else class="min-h-0 overflow-y-auto sm:max-h-96">
          <template v-for="g in groups" :key="g.key">
            <p v-if="g.label" :id="`${uid}-${g.key}`" class="px-2 pt-3 pb-1 text-xs font-semibold muted border-t border-[var(--line)] mt-1">{{ g.label }}</p>
            <ul :aria-labelledby="g.label ? `${uid}-${g.key}` : undefined" :data-notice-group="g.key">
              <li v-for="n in g.items" :key="n.id">
                <button type="button" class="w-full text-left px-2 py-2.5 rounded-field hover:bg-base-200 focus-visible:bg-base-200 flex gap-2.5" @click="go(n)">
                  <span class="mt-1.5 w-2 h-2 rounded-full shrink-0" :class="n.readAt ? 'bg-transparent' : 'bg-primary'" :aria-label="n.readAt ? undefined : t('notify.unread')" />
                  <span class="flex-1 min-w-0">
                    <span class="block text-sm" :class="{ 'font-semibold': !n.readAt }">{{ text(n) }}</span>
                    <span class="block text-meta muted">{{ when(n.createdAt) }}</span>
                  </span>
                </button>
              </li>
            </ul>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
