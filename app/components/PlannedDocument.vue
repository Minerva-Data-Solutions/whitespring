<script setup lang="ts">
// «Document de la proposta» of a planned project (accounting-invoicing OR-10): the original document sent to the client,
// uploaded with a one-time link (GET /planned-projects/{id}/files; downloads through the internal /files route). With
// the accounting flag, «Genera un enllaç de pujada» asks the API for a 30-minute link and shows its URL once, to open
// on the phone or computer that has the document.
interface PlannedFile { id: string, name: string, mimeType: string, sizeBytes: number, scanStatus: 'clean' | 'not_scanned', createdAt: string, createdByName: string }
const props = defineProps<{ plannedId: string, name: string, canLink: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const { day } = useFormat()
const tz = useTz()
/** Instant → local clock time «14:35» in the installation's time zone. */
const clock = (iso: string) => hhmm(toZoned(iso, tz.value).minutes)
const { data: docs, refresh, error, status } = await useFetch<PlannedFile[]>(() => `/api/v1/planned-projects/${props.plannedId}/files`, { default: () => [] })
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

const link = ref<{ url: string, expiresAt: string } | null>(null)
const linkInput = ref<HTMLInputElement>()
const copyFailed = ref(false)
const busy = ref(false)
async function createLink() {
  busy.value = true
  try { link.value = await $fetch<{ url: string, expiresAt: string }>(`/api/v1/planned-projects/${props.plannedId}/upload-links` as string, { method: 'POST' }) }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
/** Copy the link; if the browser refuses, say so and select it so it can be copied by hand. */
async function copy(text: string) {
  copyFailed.value = false
  try { await navigator.clipboard.writeText(text); toasts.success(t('planned.document.copied')) }
  catch {
    copyFailed.value = true
    linkInput.value?.focus()
    linkInput.value?.select()
  }
}
const headingId = computed(() => `h-pdoc-${props.plannedId}`)
</script>

<template>
  <section class="flex flex-col gap-2 border border-[var(--line)] rounded-box p-3" :aria-labelledby="headingId">
    <div class="flex flex-wrap items-center gap-2">
      <h4 :id="headingId" class="text-sm font-semibold mr-auto">{{ t('planned.document.title') }}<span class="sr-only">: {{ name }}</span></h4>
      <button v-if="link" type="button" class="btn btn-ghost btn-xs" @click="refresh()">{{ t('planned.document.refresh') }}</button>
      <button v-if="canLink" type="button" class="btn btn-xs gap-1" :disabled="busy" :aria-label="`${t('planned.document.createLink')}: ${name}`" @click="createLink"><AppIcon name="upload" :size="14" />{{ t('planned.document.createLink') }}</button>
    </div>
    <LoadError v-if="error" compact :text="t('planned.document.loadFailed')" @retry="refresh()" />
    <p v-else-if="!docs.length && status === 'pending'" class="text-meta muted" role="status">{{ t('planned.document.loading') }}</p>
    <p v-else-if="!docs.length" class="text-meta muted">{{ t('planned.document.empty') }}</p>
    <ul v-else class="flex flex-col gap-1 text-sm">
      <li v-for="d in docs" :key="d.id" class="flex flex-wrap items-baseline gap-x-2">
        <a :href="`/api/v1/files/${d.id}`" class="link font-medium" :aria-label="t('planned.document.download', { name: d.name })">{{ d.name }}</a>
        <span class="text-meta muted">{{ kb(d.sizeBytes) }} · {{ t('planned.document.uploadedBy', { name: d.createdByName, when: day(d.createdAt) }) }}<template v-if="d.scanStatus === 'not_scanned'"> · {{ t('planned.document.notScanned') }}</template></span>
      </li>
    </ul>
    <div v-if="link" class="flex flex-col gap-2" role="status">
      <p class="text-meta">{{ t('planned.document.linkHelp', { time: clock(link.expiresAt) }) }}</p>
      <div class="flex flex-wrap gap-2">
        <input ref="linkInput" :value="link.url" readonly class="input input-sm flex-1 min-w-0 font-mono text-base-content" :aria-label="t('planned.document.linkLabel')" :aria-describedby="copyFailed ? `${headingId}-copy` : undefined" @focus="($event.target as HTMLInputElement).select()">
        <button type="button" class="btn btn-sm" @click="copy(link.url)">{{ t('planned.document.copy') }}</button>
      </div>
      <p v-if="copyFailed" :id="`${headingId}-copy`" class="text-meta font-semibold" role="alert">{{ t('planned.document.copyFailed') }}</p>
    </div>
  </section>
</template>
