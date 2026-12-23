<script setup lang="ts">
// Updates for the client: anyone on the project drafts; people with the publish permission publish and withdraw.
// The text is Markdown, rendered and sanitised on the server (`bodyHtml`, the same rendering as the portal): a draft
// reads here exactly as the client will read it once published. «Nova actualització» opens the form on demand, above
// the history on a phone and beside it on a wide screen.
interface Update { id: string, title: string | null, body: string, bodyHtml: string, status: 'draft' | 'published' | 'withdrawn', version: number, authorName: string, createdAt: string, publishedAt: string | null, publishedByName: string | null, withdrawnAt: string | null }

const props = defineProps<{ projectId: string, canPublish: boolean, portalEnabled: boolean }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { data: updates, refresh, error } = await useRead<Update[]>(() => `/api/v1/projects/${props.projectId}/updates`, { default: () => [] })

const open = ref(false)
const editing = ref<Update | null>(null)
const form = reactive({ title: '', body: '' })
function startNew() {
  editing.value = null
  form.title = ''
  form.body = ''
  open.value = true
  nextTick(() => document.getElementById('update-title')?.focus())
}
function close() {
  const back = editing.value ? `update-edit-${editing.value.id}` : 'update-new'
  editing.value = null
  open.value = false
  nextTick(() => document.getElementById(back)?.focus())
}
// Unsaved text: the page asks before a change of view or leaving; opening another draft asks here.
const dirty = computed(() => open.value && (form.title !== (editing.value?.title ?? '') || form.body !== (editing.value?.body ?? '')))
useUnsavedForm(() => dirty.value)
const discard = useDiscard()
async function escClose() { if (await discard(dirty.value)) close() }
async function edit(u: Update) {
  // The update already being edited: back to its form, never copying the saved text over what was typed.
  if (open.value && editing.value?.id === u.id) { document.getElementById('update-title')?.focus(); return }
  if (!await discard(dirty.value)) return
  editing.value = u
  form.title = u.title ?? ''
  form.body = u.body
  open.value = true
  nextTick(() => document.getElementById('update-title')?.focus())
}

async function act(fn: () => Promise<unknown>) {
  try { await fn(); toasts.success(t('common.saved')); return true }
  catch (e) { toasts.error(e); return false }
  finally { await refresh() }
}
const save = async () => {
  const ok = await act(async () => {
    const body = { title: form.title || null, body: form.body }
    if (editing.value) await $fetch<unknown>(`/api/v1/updates/${editing.value.id}` as string, { method: 'PATCH', body: { ...body, version: editing.value.version } })
    else await $fetch<unknown>(`/api/v1/projects/${props.projectId}/updates` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
  })
  if (ok) close()
}
const publish = (u: Update) => act(() => $fetch<unknown>(`/api/v1/updates/${u.id}/publish` as string, { method: 'POST', body: { version: u.version } }))
const withdraw = (u: Update) => act(() => $fetch<unknown>(`/api/v1/updates/${u.id}/withdraw` as string, { method: 'POST', body: { version: u.version } }))
// Published is a state, not an action: the sky tone and the word, never the action colour.
const badge = { draft: 'badge-ghost', published: 'badge-info', withdrawn: 'badge-outline' } as const
</script>

<template>
  <div class="flex flex-col gap-3 sm:gap-4">
    <div class="flex flex-wrap items-center gap-3">
      <p class="text-sm muted flex-1 basis-64">{{ portalEnabled ? t('projectView.renderedHelp') : t('updates.portalOff') }}</p>
      <button v-if="!open" id="update-new" type="button" class="btn btn-sm gap-2" :aria-expanded="open" aria-controls="update-form" @click="startNew"><AppIcon name="plus" :size="16" />{{ t('updates.new') }}</button>
    </div>
    <div class="grid gap-4 items-start" :class="{ 'lg:grid-cols-[minmax(0,1fr)_24rem]': open }">
      <!-- The form comes first in the reading order (phones: above the history); on a wide screen it sits on the right. -->
      <form v-if="open" id="update-form" class="unfold card raised bg-base-100 lg:order-2" v-submit="save" @keydown.esc.prevent="escClose">
        <div class="card-body gap-3">
          <h2 class="card-title">{{ editing ? t('updates.editDraft') : t('updates.new') }}</h2>
          <label class="form-control"><span class="label">{{ t('updates.title') }} ({{ t('common.optional') }})</span><input id="update-title" v-model="form.title" maxlength="200" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('updates.body') }}</span><textarea v-model="form.body" required rows="7" maxlength="20000" class="textarea textarea-sm w-full" aria-describedby="update-md-help" /></label>
          <p id="update-md-help" class="text-meta muted">{{ t('updates.markdown') }}</p>
          <div class="flex gap-2">
            <button class="btn btn-primary btn-sm">{{ t('updates.saveDraft') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" @click="close">{{ t('common.cancel') }}</button>
          </div>
        </div>
      </form>
      <section class="card bg-base-100 lg:order-1 min-w-0" :aria-label="t('updates.tab')">
        <div class="card-body gap-0">
          <LoadError v-if="error" compact @retry="refresh()" />
          <p v-else-if="!updates.length" class="text-sm muted">{{ t('updates.empty') }}</p>
          <!-- Own container: hairlines only between updates, never above the first (whatever comes before it). -->
          <h2 class="sr-only">{{ t('updates.tab') }}</h2>
          <div v-if="!error && updates.length" class="flex flex-col divide-y divide-[var(--line)]">
          <article v-for="u in updates" :key="u.id" class="py-4 first:pt-0 last:pb-0 flex flex-col gap-2" :aria-labelledby="`update-h-${u.id}`">
            <div class="flex flex-wrap items-center gap-2">
              <h3 :id="`update-h-${u.id}`" class="font-semibold mr-auto break-words">{{ u.title ?? t('updates.untitled') }}</h3>
              <span class="badge badge-sm" :class="badge[u.status]">{{ t(`updates.status.${u.status}`) }}</span>
            </div>
            <!-- Rendered and sanitised on the server (services/markdown.ts): no raw HTML, no images. -->
            <!-- eslint-disable-next-line vue/no-v-html -- server-sanitised Markdown -->
            <div class="md-body text-sm break-words" v-html="u.bodyHtml" />
            <p class="text-meta muted">
              {{ t('updates.by', { name: u.authorName, date: day(u.createdAt) }) }}
              <template v-if="u.publishedAt"> · {{ t('portalCard.publishedBy', { date: day(u.publishedAt), name: u.publishedByName ?? '—' }) }}</template>
              <template v-if="u.withdrawnAt"> · {{ t('updates.withdrawnOn', { date: day(u.withdrawnAt) }) }}</template>
            </p>
            <div v-if="u.status === 'draft' || (canPublish && u.status === 'published')" class="flex flex-wrap gap-2">
              <button v-if="u.status === 'draft'" :id="`update-edit-${u.id}`" type="button" class="btn btn-sm" @click="edit(u)">{{ t('common.edit') }}</button>
              <button v-if="canPublish && u.status === 'draft'" type="button" class="btn btn-primary btn-sm" @click="publish(u)">{{ t('portalCard.publish') }}</button>
              <button v-if="canPublish && u.status === 'published'" type="button" class="btn btn-ghost btn-sm" @click="withdraw(u)">{{ t('updates.withdraw') }}</button>
            </div>
          </article>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
