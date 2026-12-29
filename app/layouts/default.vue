<script setup lang="ts">
import type { IconName as Icon } from '~/utils/icons'
const { t } = useI18n()
const me = useMe()
const settings = useSettings()
const route = useRoute()
const drawer = ref(false)
const palette = usePalette()
const { label: keyLabel, aria: keyAria } = useShortcutLabel()
const hint = useShortcutHint()
const assistant = useAssistant()
watch(() => route.fullPath, () => (drawer.value = false))

// Desktop: the menu can shrink to a rail of icons (remembered per browser). The phone drawer is always full.
const collapsed = usePersistedRef('nav.collapsed', false)
const wide = ref(false)
const rail = computed(() => collapsed.value && wide.value)

// Rail: the name of what the pointer or the keyboard is on, next to the icon (the links keep their names for
// screen readers, so this is only for the eye). It stays while the pointer is over it and Esc dismisses it.
const tip = ref<{ label: string, top: number } | null>(null)
let tipTimer: ReturnType<typeof setTimeout> | undefined
const keepTip = () => clearTimeout(tipTimer)
function showTip(ev: Event, label: string) {
  if (!rail.value) return
  keepTip()
  const box = (ev.currentTarget as HTMLElement).getBoundingClientRect()
  tip.value = { label, top: box.top + box.height / 2 }
}
function hideTip() {
  keepTip()
  tipTimer = setTimeout(() => (tip.value = null), 80)
}
watch(rail, () => (tip.value = null))

// Phone: the open menu is the only thing in reach — the page under it takes neither focus nor clicks, focus moves
// into the menu, and Esc closes it and gives focus back to the button that opened it.
const side = ref<HTMLElement | null>(null)
const more = ref<HTMLElement | null>(null)
watch(drawer, (open) => {
  if (!open) return
  // The panel becomes visible a moment after it opens (its transition), and only then can it take focus.
  const until = performance.now() + 600
  const enter = () => {
    const first = side.value?.querySelector<HTMLElement>('nav a[aria-current="page"], nav a')
    first?.focus()
    if (drawer.value && document.activeElement !== first && performance.now() < until) requestAnimationFrame(enter)
  }
  void nextTick(enter)
})
function onKey(ev: KeyboardEvent) {
  if (ev.key !== 'Escape' || document.querySelector('dialog[open]')) return
  if (tip.value) tip.value = null
  if (drawer.value) {
    drawer.value = false
    more.value?.focus()
  }
}

// Badges: what waits for this person, counted by the API. Refreshed when the page changes (something was probably
// dealt with) and once a minute while the tab is in view.
const { counts, refresh: refreshAttention } = useAttention()
let poll: ReturnType<typeof setInterval> | undefined
let media: MediaQueryList | undefined
const onMedia = () => {
  wide.value = !!media?.matches
  if (wide.value) drawer.value = false // the drawer is a phone layout: a window made wider has the menu in view
}
onMounted(() => {
  void refreshAttention()
  poll = setInterval(() => { if (!document.hidden) void refreshAttention() }, 60_000)
  media = window.matchMedia('(min-width: 1024px)')
  media.addEventListener('change', onMedia)
  onMedia()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  clearInterval(poll)
  clearTimeout(tipTimer)
  media?.removeEventListener('change', onMedia)
  window.removeEventListener('keydown', onKey)
})
watch(() => route.path, () => void refreshAttention())
onReconnect(refreshAttention)

// `exact`: current only on its own address; `also`: other sections it stands for (an accounting entry is current on its
// documents' pages too, accounting-treasury OR-1). `tip`: the rail's name when the label alone is not enough without its
// group («Inici», «Configuració»).
interface Item { to: string, label: string, icon: Icon, keys?: string, waiting?: number, exact?: boolean, also?: string[], tip?: string }
// Grouped: daily work, then the people and work around it, then accounting (only with the flag), then the company.
// `keys` are the «g» shortcuts (KeyboardShortcuts.vue), shown on hover so they can be learnt where they are used.
const nav = computed<{ label: string, items: Item[] }[]>(() => [
  { label: t('nav.groupDaily'), items: [
    { to: '/today', label: t('nav.today'), icon: 'today', keys: 'g a' },
    { to: '/goals', label: t('nav.goals'), icon: 'check', keys: 'g o' },
    { to: '/tasks', label: t('nav.tasks'), icon: 'tasks', keys: 'g t' },
    { to: '/planning', label: t('nav.planning'), icon: 'week', keys: 'g l' },
    { to: '/time', label: t('nav.time'), icon: 'time', keys: 'g h' },
    { to: '/well-done', label: t('nav.wellDone'), icon: 'heart', keys: 'g b' },
  ] },
  { label: t('nav.groupWork'), items: [
    { to: '/clients', label: t('nav.clients'), icon: 'clients', keys: 'g c' },
    { to: '/projects', label: t('nav.projects'), icon: 'projects', keys: 'g p' },
    { to: '/requests', label: t('nav.requests'), icon: 'inbox', waiting: counts.value?.requests },
    { to: '/proposals', label: t('nav.proposals'), icon: 'proposal', waiting: counts.value?.proposals },
    { to: '/conversations', label: t('nav.conversations'), icon: 'chat', waiting: counts.value?.conversations },
  ] },
  ...(me.value?.canManageAccounting ? [{ label: t('nav.groupAccounting'), items: ([
    { to: '/accounting', label: t('nav.accountingHome'), icon: 'pie', exact: true, also: ['/accounting/accounts'] },
    { to: '/accounting/sales', label: t('nav.accountingSales'), icon: 'invoice', also: ['/accounting/invoices', '/accounting/quotes'] },
    { to: '/accounting/expenses', label: t('nav.accountingExpenses'), icon: 'wallet', also: ['/accounting/assets'] },
    { to: '/accounting/people', label: t('nav.accountingPeople'), icon: 'user' },
    { to: '/accounting/settings', label: t('nav.accountingSettings'), icon: 'sliders' },
  ] as Item[]).map(i => ({ ...i, tip: `${t('nav.groupAccounting')} · ${i.label}` })) }] : []),
  { label: t('nav.groupAdmin'), items: [
    ...(me.value?.canViewFinance ? [{ to: '/finance', label: t('nav.finance'), icon: 'money' as Icon, keys: 'g e' }] : []),
    { to: '/settings', label: t('nav.settings'), icon: 'settings', keys: 'g s' },
  ] },
])
// Mobile: the four daily destinations at hand, the rest behind «Més» (the drawer).
// The phone tab bar keeps the four daily places plus «More»; Goals and «Coses ben fetes» live in the drawer there.
const tabs = computed(() => nav.value[0]!.items.filter(i => i.to !== '/goals' && i.to !== '/well-done'))
const under = (path: string, to: string) => path === to || path.startsWith(`${to}/`)
const isCurrent = (item: Item) => (item.exact ? route.path === item.to : under(route.path, item.to)) || !!item.also?.some(p => under(route.path, p))
const shown = (n?: number) => (!n ? '' : n > 99 ? '99+' : String(n))
const tipFor = (item: Item) => (item.waiting ? `${item.label} · ${t('nav.waiting', { n: item.waiting })}` : item.tip ?? item.label)
/** Anything waiting behind «Més» on a phone, so the bar can say so. */
const waitingElsewhere = computed(() => (counts.value ? counts.value.requests + counts.value.proposals + counts.value.conversations : 0))

// Phone menu: «Avisos», with the bell's own unread count. The header (and the bell) is inert under the open menu, so
// the entry closes the menu first and then asks the bell to open (v0.36.3).
const notices = useNotificationBell()
async function showNotices() {
  drawer.value = false
  await nextTick()
  notices.show()
}

// Opening the app found that this device is no longer in the person's list (removed from another browser, or its
// session ended): it stopped receiving, said once; the settings card offers to turn push on again.
const push = usePush()
const privateNotes = usePrivateNotes()
const toasts = useToasts()
watch(push.stopped, (stopped) => {
  if (!stopped) return
  toasts.warning(t('push.stopped'))
  push.stopped.value = false
})

async function signOut() {
  await privateNotes.forget()
  // This browser stops receiving push for the person who leaves (the server's device goes with the session).
  await push.forget()
  try { await $fetch<unknown>('/api/auth/sign-out' as string, { method: 'POST', body: {} }) }
  catch (e) { console.error('[auth] sign-out failed', e) }
  tellSessionChanged()
  me.value = null
  await navigateTo('/login')
  forgetAllReads()
}
</script>

<template>
  <div class="drawer lg:drawer-open">
    <input id="nav-drawer" v-model="drawer" type="checkbox" class="drawer-toggle" tabindex="-1" aria-hidden="true">
    <div class="drawer-content flex flex-col min-h-screen bg-base-200" :inert="drawer || undefined">
      <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:p-2 focus:bg-base-100 focus:z-50">{{ t('app.skip') }}</a>
      <header class="navbar bg-(--chrome) border-b border-(--edge) gap-2 sticky top-0 z-20 min-h-16 px-4 sm:px-8 lg:px-10">
        <TimerBar class="flex-1 min-w-0" />
        <button type="button" class="btn btn-sm gap-2 hidden sm:inline-flex font-medium" :title="t('palette.title')" :aria-keyshortcuts="keyAria('mod+k')" @click="palette.show('search')"><AppIcon name="search" :size="16" /><span class="hidden md:inline">{{ t('palette.short') }}</span><span class="sr-only md:hidden">{{ t('palette.short') }}</span><kbd class="kbd kbd-xs">{{ keyLabel('mod+k') }}</kbd></button>
        <button type="button" class="btn btn-sm btn-square sm:hidden" :aria-label="t('palette.title')" :aria-keyshortcuts="keyAria('mod+k')" @click="palette.show('search')"><AppIcon name="search" :size="16" /></button>
        <button type="button" class="btn btn-sm max-md:btn-square md:gap-2 font-medium" :title="t('assistant.open')" :aria-keyshortcuts="keyAria('mod+j')" :aria-expanded="assistant.mode.value === 'full'" aria-haspopup="dialog" @click="assistant.toggleFull()"><AppIcon name="spark" :size="16" /><span class="hidden md:inline">{{ t('assistant.title') }}</span><span class="sr-only md:hidden">{{ t('assistant.title') }}</span><kbd class="kbd kbd-xs hidden md:inline-flex">{{ keyLabel('mod+j') }}</kbd></button>
        <NotificationBell :logo="settings?.logoUrl" />
      </header>
      <!-- Under the bar and always in view: no connection, or a new version (installable-app OR-3). -->
      <div class="sticky top-16 z-10"><ConnectionBanner /><NewVersionBanner /></div>
      <main id="main" class="flex-1 px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8 lg:px-10 lg:pb-12 max-w-7xl w-full mx-auto">
        <slot />
      </main>
    </div>
    <div class="drawer-side z-30">
      <label for="nav-drawer" class="drawer-overlay" aria-hidden="true" />
      <!-- On a phone the drawer ends above the tab bar, so its last row (the account) is never hidden behind it; a menu
           taller than the screen scrolls inside its list (v0.26.0 added «Comptabilitat», v0.29.0 made it a group of four). -->
      <aside id="nav-side" ref="side" class="group/side bg-(--chrome) border-r border-(--edge) h-full flex flex-col w-72 max-w-[85vw] lg:w-64 max-lg:pb-[calc(4rem+env(safe-area-inset-bottom))] lg:data-[collapsed]:w-[4.5rem] transition-[width] duration-150 motion-reduce:transition-none" :data-collapsed="collapsed || undefined">
        <div class="px-5 h-16 flex items-center gap-2.5 font-extrabold text-lg tracking-tight shrink-0 lg:group-data-[collapsed]/side:px-0 lg:group-data-[collapsed]/side:justify-center">
          <img v-if="settings?.logoUrl" :src="settings.logoUrl" alt="" class="h-7 w-auto">
          <BrandMark v-else class="size-7 shrink-0" />
          <span class="truncate lg:group-data-[collapsed]/side:sr-only">{{ settings?.brandName ?? 'Whitespring' }}</span>
        </div>
        <nav :aria-label="t('app.menu')" class="flex flex-col gap-4 px-3 pt-2 overflow-y-auto min-h-0">
          <div v-for="(group, gi) in nav" :key="gi" role="group" :aria-labelledby="`nav-group-${gi}`">
            <p :id="`nav-group-${gi}`" class="px-3 pb-1 text-xs font-semibold muted lg:group-data-[collapsed]/side:sr-only">{{ group.label }}</p>
            <hr v-if="gi" class="hidden lg:group-data-[collapsed]/side:block mx-2 mb-3 border-0 border-t border-[var(--line)]" aria-hidden="true">
            <ul class="flex flex-col gap-0.5">
              <li v-for="item in group.items" :key="item.to">
                <NuxtLink :to="item.to" class="nav-item nav-main group/item lg:group-data-[collapsed]/side:justify-center lg:group-data-[collapsed]/side:px-0" :aria-current="isCurrent(item) ? 'page' : undefined" @mouseenter="showTip($event, tipFor(item))" @mouseleave="hideTip" @focus="showTip($event, tipFor(item))" @blur="hideTip">
                  <span class="relative shrink-0">
                    <AppIcon :name="item.icon" />
                    <!-- Rail: a dot on the icon stands for the count (the link's name still says how many). -->
                    <span v-if="item.waiting" class="hidden lg:group-data-[collapsed]/side:block absolute -top-1 -right-1.5 size-2.5 rounded-full bg-accent border border-(--edge)" aria-hidden="true" />
                  </span>
                  <span class="nav-label flex-1 truncate lg:group-data-[collapsed]/side:sr-only">{{ item.label }}</span>
                  <span v-if="item.waiting" class="badge badge-sm num bg-[var(--tone-rose)] text-base-content lg:group-data-[collapsed]/side:sr-only"><span aria-hidden="true">{{ shown(item.waiting) }}</span><span class="sr-only">{{ t('nav.waiting', { n: item.waiting }) }}</span></span>
                  <kbd v-else-if="item.keys && hint.on(item.keys)" class="kbd kbd-xs uppercase opacity-0 group-hover/item:opacity-100 group-focus-visible/item:opacity-100 max-lg:hidden lg:group-data-[collapsed]/side:hidden" aria-hidden="true">{{ item.keys }}</kbd>
                </NuxtLink>
              </li>
            </ul>
          </div>
        </nav>
        <div class="mt-auto p-3 pt-6 flex flex-col gap-2">
          <button type="button" class="nav-item nav-main lg:hidden" aria-haspopup="true" @click="showNotices">
            <AppIcon name="bell" /><span class="nav-label flex-1 text-left truncate">{{ t('notify.title') }}</span>
            <span v-if="notices.unread.value" class="badge badge-sm num bg-[var(--tone-rose)] text-base-content"><span aria-hidden="true">{{ shown(notices.unread.value) }}</span><span class="sr-only">{{ t('notify.unreadCount', { n: notices.unread.value }) }}</span></span>
          </button>
          <button type="button" class="nav-item nav-main max-lg:hidden lg:group-data-[collapsed]/side:justify-center lg:group-data-[collapsed]/side:px-0" :aria-pressed="collapsed" @mouseenter="showTip($event, t('nav.expand'))" @mouseleave="hideTip" @focus="showTip($event, t('nav.expand'))" @blur="hideTip" @click="collapsed = !collapsed">
            <AppIcon name="panel" /><span class="nav-label flex-1 text-left truncate lg:group-data-[collapsed]/side:sr-only">{{ collapsed ? t('nav.expand') : t('nav.collapse') }}</span>
          </button>
          <!-- The account: the name leads to the person's own settings; signing out sits next to it. -->
          <div class="flex items-center gap-1 rounded-box border border-(--edge) bg-base-200 p-1.5 lg:group-data-[collapsed]/side:flex-col lg:group-data-[collapsed]/side:border-0 lg:group-data-[collapsed]/side:bg-transparent lg:group-data-[collapsed]/side:p-0">
            <NuxtLink :to="{ path: '/settings', query: { tab: 'notifications' } }" class="flex items-center gap-3 min-w-0 flex-1 rounded-field p-1 hover:bg-[var(--hover)]" :title="rail ? undefined : t('nav.account')" @mouseenter="showTip($event, `${me?.name ?? ''} · ${t('nav.account')}`)" @mouseleave="hideTip" @focus="showTip($event, `${me?.name ?? ''} · ${t('nav.account')}`)" @blur="hideTip">
              <AvatarDot :name="me?.name" size="md" />
              <span class="min-w-0 flex-1 leading-tight lg:group-data-[collapsed]/side:sr-only">
                <span class="block truncate font-semibold text-sm">{{ me?.name }}</span>
                <span class="block truncate muted text-xs">{{ me?.email }}</span>
                <span class="sr-only"> · {{ t('nav.account') }}</span>
              </span>
            </NuxtLink>
            <!-- «Instal·la l'app» sits in the account row so the menu gets no taller (a phone has no room to spare).
                 Only in a browser tab (`browser-only`): the installed app does not offer to install itself. -->
            <InstallApp v-slot="{ open }">
              <button type="button" class="btn btn-sm btn-circle btn-ghost shrink-0 browser-only" :aria-label="t('install.title')" :title="rail ? undefined : t('install.title')" aria-haspopup="dialog" @mouseenter="showTip($event, t('install.title'))" @mouseleave="hideTip" @focus="showTip($event, t('install.title'))" @blur="hideTip" @click="open"><AppIcon name="download" :size="16" /></button>
            </InstallApp>
            <button type="button" class="btn btn-sm btn-circle btn-ghost shrink-0" :aria-label="t('nav.signOut')" :title="rail ? undefined : t('nav.signOut')" @mouseenter="showTip($event, t('nav.signOut'))" @mouseleave="hideTip" @focus="showTip($event, t('nav.signOut'))" @blur="hideTip" @click="signOut"><AppIcon name="logout" :size="16" /></button>
          </div>
        </div>
      </aside>
    </div>
    <!-- Mobile tab bar: daily destinations; «Més» opens the full menu (and closes it), and says when something waits there. -->
    <nav class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-(--chrome) border-t border-(--edge) grid grid-cols-5 h-[calc(4rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)]" :aria-label="t('app.tabs')">
      <NuxtLink v-for="item in tabs" :key="item.to" :to="item.to" class="nav-tab flex flex-col items-center justify-center gap-0.5 text-xs font-semibold" :class="isCurrent(item) && !drawer ? 'nav-tab-on' : ''" :aria-current="isCurrent(item) ? 'page' : undefined">
        <AppIcon :name="item.icon" :size="22" />{{ item.label }}
      </NuxtLink>
      <button ref="more" type="button" class="nav-tab flex flex-col items-center justify-center gap-0.5 text-xs font-semibold" :class="drawer ? 'nav-tab-on' : ''" aria-controls="nav-side" :aria-expanded="drawer" @click="drawer = !drawer">
        <span class="relative">
          <AppIcon :name="drawer ? 'close' : 'more'" :size="22" />
          <span v-if="waitingElsewhere && !drawer" class="absolute -top-1 -right-2 size-2.5 rounded-full bg-accent border border-(--edge)" aria-hidden="true" />
        </span>
        {{ drawer ? t('nav.close') : t('app.more') }}<span v-if="waitingElsewhere && !drawer" class="sr-only"> · {{ t('nav.waiting', { n: waitingElsewhere }) }}</span>
      </button>
    </nav>
    <!-- Outside the drawer on purpose: the drawer's panel is a containing block for fixed elements. -->
    <div v-if="tip" class="max-lg:hidden fixed z-50 left-[4.75rem] -translate-y-1/2 rounded-field bg-base-content text-base-100 text-sm font-semibold px-2.5 py-1.5 whitespace-nowrap" :style="{ top: `${tip.top}px` }" aria-hidden="true" data-rail-tip @mouseenter="keepTip" @mouseleave="hideTip">{{ tip.label }}</div>
    <ToastStack />
    <CommandPalette />
    <PlanTaskDialog />
    <TaskActionPicker />
    <TaskSheet />
    <ConfirmDialog />
    <KeyboardShortcuts />
    <AssistantPanel />
  </div>
</template>
