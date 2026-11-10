<script setup lang="ts">
// Which notifications also arrive by email (in-app is always on).
interface Pref { kind: string, inApp: true, email: boolean }
// `base`: /api/v1/me for the team, /api/v1/portal for client users (portal-client 05).
const props = withDefaults(defineProps<{ base?: string }>(), { base: '/api/v1/me' })
const { t } = useI18n()
const toasts = useToasts()
const { data: prefs, refresh } = await useFetch<Pref[]>(`${props.base}/notification-preferences`, { default: () => [] })
async function toggle(p: Pref) {
  try { await $fetch<unknown>(`${props.base}/notification-preferences/${p.kind}` as string, { method: 'PUT', body: { email: !p.email } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="card bg-base-100 border border-base-300">
    <div class="card-body p-4 gap-2">
      <h2 class="font-semibold">{{ t('notify.prefs') }}</h2>
      <p class="text-sm opacity-70">{{ t('notify.prefsHelp') }}</p>
      <ul class="flex flex-col gap-2">
        <li v-for="p in prefs" :key="p.kind">
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" class="toggle toggle-sm" :checked="p.email" @change="toggle(p)">
            {{ t(`notify.kind.${p.kind}`) }}
          </label>
        </li>
      </ul>
    </div>
  </div>
</template>
