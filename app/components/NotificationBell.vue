<script setup lang="ts">
// In-app notifications. Messages are composed from i18n by kind; the server only stores the resource's name.
interface Notice { id: string, kind: string, title: string, path: string, readAt: string | null, createdAt: string }

// `base`: /api/v1/me for the team, /api/v1/portal for client users (portal-client 05).
const props = withDefaults(defineProps<{ base?: string }>(), { base: '/api/v1/me' })
const { t } = useI18n()
const open = ref(false)
const { data: list, refresh } = await useFetch<Notice[]>(`${props.base}/notifications`, { query: { limit: 30 }, default: () => [] })
const unread = computed(() => list.value.filter(n => !n.readAt).length)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => refresh(), 60_000) })
onBeforeUnmount(() => clearInterval(timer))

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
const tz = useTz()
const when = (iso: string) => { const z = toZoned(iso, tz.value); return `${z.date} ${hhmm(z.minutes)}` }
</script>

<template>
  <div class="dropdown dropdown-end">
    <button type="button" class="btn btn-sm btn-square indicator" :aria-expanded="open" @click="open = !open; if (open) refresh()">
      <span class="sr-only">{{ t('notify.open') }}</span>
      <AppIcon name="bell" :size="18" />
      <span v-if="unread" class="indicator-item badge badge-xs bg-[var(--tone-rose)] text-base-content num">{{ unread }}<span class="sr-only"> {{ t('notify.unread') }}</span></span>
    </button>
    <div v-if="open" class="dropdown-content z-40 mt-2 w-80 max-w-[90vw] card bg-base-100 border border-base-300 shadow-sm" @keydown.esc="open = false">
      <div class="card-body p-2 gap-1">
        <div class="flex items-center px-2 py-1">
          <span class="font-medium text-sm mr-auto">{{ t('notify.title') }}</span>
          <button v-if="unread" type="button" class="btn btn-ghost btn-xs" @click="readAll">{{ t('notify.markAll') }}</button>
        </div>
        <p v-if="!list.length" class="text-sm opacity-70 px-2 py-3">{{ t('notify.empty') }}</p>
        <ul v-else class="max-h-96 overflow-y-auto">
          <li v-for="n in list" :key="n.id">
            <button type="button" class="w-full text-left px-2 py-2 rounded-box hover:bg-base-200 focus-visible:bg-base-200 flex gap-2" @click="go(n)">
              <span class="mt-1.5 w-2 h-2 rounded-full shrink-0" :class="n.readAt ? 'bg-transparent' : 'bg-primary'" :aria-label="n.readAt ? undefined : t('notify.unread')" />
              <span class="flex-1 min-w-0">
                <span class="block text-sm" :class="{ 'font-medium': !n.readAt }">{{ text(n) }}</span>
                <span class="block text-xs opacity-70">{{ when(n.createdAt) }}</span>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
