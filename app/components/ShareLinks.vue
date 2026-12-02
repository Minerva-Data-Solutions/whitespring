<script setup lang="ts">
// «Enllaç per compartir» (accounting-invoicing OR-7): signed links that open the document's stored PDF without signing
// in. Two separate steps: «Crea l'enllaç» (with its expiry) makes one; then «Comparteix-lo» shows it with «Copia» and
// «Obre». The URL comes only in the create response, so it is shown once; if the browser refuses to copy it, the page
// says so and selects it for copying by hand. The list shows the active links with their expiry and uses, and «Revoca»
// stops one at once. `base` is the document's API path (`/api/v1/invoices/<id>`; quotes reuse it in OR-8).
interface ShareLink { id: string, status: 'active' | 'expired' | 'revoked', expiresAt: string, lastUsedAt: string | null, uses: number, createdAt: string }
const props = defineProps<{ base: string }>()

const { t } = useI18n()
const toasts = useToasts()
const { day, when } = useFormat()
const { confirm } = useConfirm()

const { data: links, error, refresh } = await useFetch<ShareLink[]>(() => `${props.base}/share-links` as string, { default: () => [] })
const active = computed(() => links.value.filter(l => l.status === 'active'))

const DAYS = [1, 7, 14, 30] as const
const form = reactive({ expiresInDays: 7, busy: false })
const url = ref<string | null>(null)
const urlInput = ref<HTMLInputElement>()
const copyFailed = ref(false)
async function create() {
  form.busy = true
  try {
    const link = await $fetch<ShareLink & { url: string }>(`${props.base}/share-links` as string, { method: 'POST', body: { expiresInDays: Number(form.expiresInDays) } })
    url.value = link.url
    copyFailed.value = false
    toasts.success(t('accounting.share.created'))
    // The «create» step is done: the focus goes to the link, the start of «share it».
    void nextTick(() => urlInput.value?.focus())
    await refresh()
  }
  catch (e) { toasts.error(e) }
  finally { form.busy = false }
}
/** Copy the link; if the browser refuses, say so and select it so it can be copied by hand. */
async function copy(text: string) {
  copyFailed.value = false
  try { await navigator.clipboard.writeText(text); toasts.success(t('accounting.share.copied')) }
  catch {
    copyFailed.value = true
    urlInput.value?.focus()
    urlInput.value?.select()
  }
}
async function revoke(l: ShareLink) {
  if (!await confirm({ title: t('accounting.share.revokeTitle'), text: t('accounting.share.revokeText'), confirmLabel: t('accounting.share.revoke'), danger: true })) return
  try {
    await $fetch(`/api/v1/share-links/${l.id}` as string, { method: 'DELETE' })
    toasts.success(t('accounting.share.revoked'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-share">
    <div class="card-body gap-3">
      <div>
        <h2 id="h-share" class="section-title">{{ t('accounting.share.title') }}</h2>
        <p class="text-sm muted mt-1">{{ t('accounting.share.help') }}</p>
      </div>
      <div class="flex flex-col gap-3 sm:flex-row sm:items-stretch">
        <form class="task-step flex-1" aria-labelledby="share-step-create" v-submit="create">
          <h3 id="share-step-create" class="task-step-title"><span class="task-step-n" aria-hidden="true">1</span>{{ t('accounting.share.stepCreate') }}</h3>
          <div class="flex flex-wrap gap-2 items-end">
            <label class="form-control"><span class="label">{{ t('accounting.share.expiresIn') }}</span>
              <select v-model="form.expiresInDays" class="select select-sm">
                <option v-for="n in DAYS" :key="n" :value="n">{{ t('accounting.share.days', n) }}</option>
              </select>
            </label>
            <button class="btn btn-sm" :disabled="form.busy">{{ t('accounting.share.create') }}</button>
          </div>
        </form>
        <section class="task-step flex-[1.4] min-w-0" aria-labelledby="share-step-share">
          <h3 id="share-step-share" class="task-step-title"><span class="task-step-n" aria-hidden="true">2</span>{{ t('accounting.share.stepShare') }}</h3>
          <template v-if="url">
            <input
              ref="urlInput" :value="url" readonly class="input input-sm w-full font-mono text-base-content" :aria-label="t('accounting.share.url')"
              :aria-describedby="copyFailed ? 'share-once share-copy-failed' : 'share-once'" @focus="($event.target as HTMLInputElement).select()"
            >
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm" @click="copy(url)">{{ t('accounting.share.copy') }}</button>
              <a :href="url" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-ghost">{{ t('accounting.share.open') }}<span class="sr-only"> {{ t('accounting.share.newTab') }}</span></a>
            </div>
            <p v-if="copyFailed" id="share-copy-failed" role="alert" class="text-meta font-semibold">{{ t('accounting.share.copyFailed') }}</p>
            <p id="share-once" class="text-meta">{{ t('accounting.share.once') }}</p>
          </template>
          <p v-else class="text-sm muted">{{ t('accounting.share.shareFirst') }}</p>
        </section>
      </div>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!active.length" class="text-sm muted">{{ t('accounting.share.none') }}</p>
      <template v-else>
        <h3 class="font-semibold text-sm">{{ t('accounting.share.active') }}</h3>
        <ul class="rows">
          <li v-for="l in active" :key="l.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div class="flex-1 min-w-48 text-sm">
              <span class="font-semibold">{{ t('accounting.share.expires', { date: day(l.expiresAt) }) }}</span>
              · {{ t('accounting.share.uses', l.uses) }}<template v-if="l.lastUsedAt">, {{ t('accounting.share.lastUsed', { when: when(l.lastUsedAt) }) }}</template>
            </div>
            <button type="button" class="btn btn-ghost btn-sm text-error" :aria-label="t('accounting.share.revokeLabel', { date: day(l.expiresAt) })" @click="revoke(l)">{{ t('accounting.share.revoke') }}</button>
          </li>
        </ul>
      </template>
    </div>
  </section>
</template>
