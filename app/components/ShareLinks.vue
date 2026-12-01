<script setup lang="ts">
// «Comparteix un enllaç» (accounting-invoicing OR-7): signed links that open the document's stored PDF without signing
// in. The URL comes only in the create response, so it is shown (and copied) once; the list shows the active links with
// their expiry and uses, and «Revoca» stops one at once. `base` is the document's API path (`/api/v1/invoices/<id>`;
// quotes reuse it in OR-8).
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
async function create() {
  form.busy = true
  try {
    const link = await $fetch<ShareLink & { url: string }>(`${props.base}/share-links` as string, { method: 'POST', body: { expiresInDays: Number(form.expiresInDays) } })
    url.value = link.url
    toasts.success(t('accounting.share.created'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
  finally { form.busy = false }
}
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toasts.success(t('common.copied')) }
  catch (e) { console.error('[share-links] clipboard failed', e) }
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
      <form class="flex flex-wrap gap-2 items-end" v-submit="create">
        <label class="form-control"><span class="label">{{ t('accounting.share.expiresIn') }}</span>
          <select v-model="form.expiresInDays" class="select select-sm">
            <option v-for="n in DAYS" :key="n" :value="n">{{ t('accounting.share.days', n) }}</option>
          </select>
        </label>
        <button class="btn btn-sm" :disabled="form.busy">{{ t('accounting.share.create') }}</button>
      </form>
      <div v-if="url" role="alert" class="alert alert-warning block">
        <span class="text-sm">{{ t('accounting.share.once') }}</span>
        <div class="flex gap-2 w-full mt-2">
          <input :value="url" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('accounting.share.url')" @focus="($event.target as HTMLInputElement).select()">
          <button type="button" class="btn btn-sm" @click="copy(url)">{{ t('common.copy') }}</button>
        </div>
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
