<script setup lang="ts">
// Push notifications (installable-app 06, OR-7): turn them on for this device, see my devices, try one and remove one.
// Whether it can work here is said in words (installation, browser, permission): never a disabled button without a
// reason. The per-kind switches live in NotificationPrefs, below this card.
import type { PushDevice } from '~/composables/usePush'

type TestResult = { status: 'sent' | 'gone' | 'failed', code: string | null }
const { t } = useI18n()
const fmt = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const push = usePush()
const { data: pub } = usePublicSettings()
const brand = computed(() => pub.value?.brandName ?? 'Whitespring')

const configured = computed(() => push.config.value?.enabled === true)
const [{ error: configError, refresh: reloadConfig }, { data: devices, refresh, error: devicesError }] = await Promise.all([
  // The installation's side is known before the page shows (asked once: it only changes when the server restarts); this
  // browser's side only once it runs here.
  useAsyncData('push-config', async () => !!(push.config.value ?? await push.loadConfig())),
  useRead<PushDevice[]>(push.devicesUrl, { default: () => [] }),
])
onMounted(() => void push.inspect())
onReconnect(() => { void refresh() })

const state = push.state
const ICONS = { on: 'bell', off: 'bell', denied: 'lock', ios_install: 'download', not_configured: 'plug', worker_off: 'plug', dev: 'plug', unsupported: 'warn' } as const
/** The server's device of this session counts as «this device» only while the browser still holds its subscription. */
const here = (d: PushDevice) => d.current && state.value === 'on'
const name = (d: PushDevice) => d.label ?? t('push.unnamed')

const toggle = ref<HTMLButtonElement>()
const title = ref<HTMLElement>()
const working = ref(false)
/** Said to a screen reader when this device's state changes (the toast says it to the eye). */
const announce = ref('')
function say(text: string, kind: 'success' | 'warning' = 'success') {
  announce.value = text
  toasts[kind](text)
}

async function enable() {
  if (working.value) return
  working.value = true
  try {
    const result = await push.enable()
    if (result === 'on') say(t('push.enabled'))
    else if (result === 'dismissed') say(t('push.dismissed'), 'warning')
    else if (result === 'unavailable') say(t('push.unavailable'), 'warning')
    // `denied`: the card itself now explains how to allow them again.
  }
  catch (e) {
    // The server's refusal has its own sentence; anything else is the browser failing to subscribe.
    if (errorCode(e) === 'generic') say(t('push.unavailable'), 'warning')
    else toasts.error(e)
  }
  finally {
    working.value = false
    await refresh()
  }
}

async function disable() {
  if (working.value) return
  working.value = true
  try {
    await push.disable(devices.value.find(d => d.current)?.id)
    say(t('push.disabled'))
  }
  catch (e) { toasts.error(e) }
  finally {
    working.value = false
    await refresh()
  }
}

// What the push service answered to «Envia una prova», per device, until the list changes.
const results = reactive(new Map<string, TestResult>())
const testing = ref<string | null>(null)
async function test(d: PushDevice) {
  if (testing.value) return
  testing.value = d.id
  results.delete(d.id)
  try {
    const r = await $fetch<TestResult>(`${push.devicesUrl}/${d.id}/test` as string, { method: 'POST' })
    results.set(d.id, r)
    if (r.status === 'gone') {
      // The service no longer knows the device and the server removed it: say so where the row was.
      say(t('push.result.gone'), 'warning')
      if (here(d)) await push.disable()
      await refresh()
    }
  }
  catch (e) { toasts.error(e) }
  finally { testing.value = null }
}

async function remove(d: PushDevice) {
  if (!await confirm({ title: t('push.removeTitle', { name: name(d) }), text: t('push.removeText'), confirmLabel: t('common.remove'), danger: true })) return
  try {
    if (here(d)) await push.disable(d.id)
    else await $fetch<unknown>(`${push.devicesUrl}/${d.id}` as string, { method: 'DELETE' })
    results.delete(d.id)
    say(t('push.removed'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
  // The row and its buttons are gone: focus goes to the card instead of being dropped.
  await nextTick()
  ;(toggle.value ?? title.value)?.focus()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="push-title" data-push>
    <div class="card-body gap-4">
      <div>
        <h2 id="push-title" ref="title" tabindex="-1" class="section-title">{{ t('push.title') }}</h2>
        <p class="text-sm muted mt-1">{{ t('push.help', { brand }) }}</p>
      </div>
      <p class="sr-only" role="status">{{ announce }}</p>
      <LoadError v-if="configError" compact @retry="reloadConfig()" />
      <p v-else-if="!state" class="text-sm muted">{{ t('push.checking') }}</p>
      <template v-else>
        <div class="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-field border border-(--edge) px-3 py-3" :class="state === 'on' ? 'bg-[var(--tone-sage)]' : ''" :data-push-state="state">
          <AppIcon :name="ICONS[state]" :size="18" class="mt-0.5 shrink-0" />
          <div class="flex-1 min-w-52">
            <p class="font-semibold">{{ t(`push.state.${state}.title`) }}</p>
            <p class="text-sm muted">{{ t(`push.state.${state}.text`, { brand }) }}</p>
          </div>
          <!-- One button for both: it stays where it is when the state flips, so keyboard focus is not lost. -->
          <button v-if="state === 'off' || state === 'on'" ref="toggle" type="button" class="btn btn-sm h-auto min-h-8 py-1 max-w-full whitespace-normal" :class="{ 'btn-primary': state === 'off' }" :aria-busy="working" @click="state === 'on' ? disable() : enable()">{{ t(state === 'on' ? 'push.disable' : 'push.enable') }}</button>
          <InstallApp v-else-if="state === 'ios_install'" v-slot="{ open }">
            <button type="button" class="btn btn-sm gap-2" aria-haspopup="dialog" @click="open"><AppIcon name="download" :size="16" />{{ t('push.howToInstall') }}</button>
          </InstallApp>
        </div>

        <div v-if="configured" class="flex flex-col gap-2">
          <div>
            <h3 class="font-semibold text-sm">{{ t('push.devices') }}</h3>
            <p class="text-meta muted">{{ t('push.devicesHelp') }}</p>
          </div>
          <LoadError v-if="devicesError" compact @retry="refresh()" />
          <p v-else-if="!devices.length" class="text-sm muted">{{ t('push.noDevices') }}</p>
          <ul v-else class="flex flex-col divide-y divide-(--edge) border-y border-(--edge)">
            <li v-for="d in devices" :key="d.id" class="flex flex-wrap items-center gap-x-2 gap-y-1.5 py-2.5">
              <div class="flex-1 min-w-48">
                <p class="font-medium flex flex-wrap items-center gap-2">{{ name(d) }}<span v-if="here(d)" class="badge badge-sm badge-outline">{{ t('push.thisDevice') }}</span></p>
                <p class="text-meta muted">{{ t('push.since', { date: fmt.day(d.createdAt) }) }} · {{ d.lastSuccessAt ? t('push.lastSuccess', { date: fmt.when(d.lastSuccessAt) }) : t('push.neverSent') }}</p>
                <p v-if="results.get(d.id)" class="text-sm mt-1 flex items-start gap-1.5" role="status">
                  <AppIcon :name="results.get(d.id)!.status === 'sent' ? 'check' : 'warn'" :size="16" class="mt-0.5 shrink-0" />
                  <span>{{ t(`push.result.${results.get(d.id)!.status}`, { code: results.get(d.id)!.code ?? '' }) }}</span>
                </p>
              </div>
              <button type="button" class="btn btn-sm btn-ghost" :aria-label="t('push.testFor', { name: name(d) })" :aria-busy="testing === d.id" @click="test(d)">{{ testing === d.id ? t('common.sending') : t('push.test') }}</button>
              <button type="button" class="btn btn-sm btn-ghost" :aria-label="t('push.removeFor', { name: name(d) })" @click="remove(d)">{{ t('common.remove') }}</button>
            </li>
          </ul>
        </div>
      </template>
    </div>
  </section>
</template>
