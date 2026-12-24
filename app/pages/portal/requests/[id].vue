<script setup lang="ts">
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const toasts = useToasts()
const id = String(useRoute().params.id)
const { data: r, error, refresh } = await useRead(`/api/v1/portal/requests/${id}`)
useHead({ title: () => r.value?.title ?? t('portalRequests.title') })
const { when } = useFormat()
const badge = { new: 'badge-info', in_progress: 'badge-warning', resolved: 'badge-success', discarded: 'badge-ghost' } as const
const reply = ref('')
const busy = ref(false)
async function send() {
  busy.value = true
  try {
    await $fetch(`/api/v1/portal/requests/${id}/replies` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { body: reply.value } })
    reply.value = ''
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
  await refresh()
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <NuxtLink v-if="r" :to="`/portal/projects/${r.projectId}/conversations`" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1"><AppIcon name="back" :size="16" />{{ t('portal.nav.chat') }}</NuxtLink>
    <PageError v-if="error" :error="error" @retry="refresh()" />
    <template v-else-if="r">
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="page-title mr-auto">{{ r.title }}</h1>
        <span class="badge">{{ t(`requests.kind.${r.kind}`) }}</span>
        <span class="badge" :class="badge[r.status]">{{ t(`requests.status.${r.status}`) }}</span>
      </div>
      <p class="text-sm opacity-80">{{ r.createdByName }} · {{ when(r.createdAt) }}</p>
      <div v-if="r.closedReason" role="status" class="alert" :class="r.status === 'discarded' ? 'alert-warning' : 'alert-success'">
        <span><span class="font-medium">{{ t(`portalRequests.closed.${r.status}`) }}</span> {{ r.closedReason }}</span>
      </div>
      <section class="card bg-base-100" aria-labelledby="h-conv">
        <div class="card-body gap-3">
          <h2 id="h-conv" class="sr-only">{{ t('requests.conversation') }}</h2>
          <!-- Rendered and sanitised on the server (services/markdown.ts). -->
          <div class="[&_a]:link" v-html="r.bodyHtml" />
          <ul class="flex flex-col gap-3 border-t border-(--edge) pt-3">
            <li v-for="c in r.comments" :key="c.id" class="text-sm">
              <span class="font-medium">{{ c.authorName }}</span>
              <span v-if="c.fromTeam" class="badge badge-xs badge-primary ml-1">{{ t('comments.team') }}</span>
              <span class="text-meta muted ml-1">{{ when(c.createdAt) }}</span>
              <div class="[&_a]:link" v-html="c.bodyHtml" />
            </li>
            <li v-if="!r.comments.length" class="text-sm muted">{{ t('portalRequests.noReplies') }}</li>
          </ul>
          <div v-if="r.attachments.length" class="border-t border-(--edge) pt-3">
            <h3 class="text-sm font-medium">{{ t('portalDocs.attachments') }}</h3>
            <ul class="text-sm">
              <li v-for="a in r.attachments" :key="a.id"><a :href="`/api/v1/portal/client-documents/${a.id}/file`" class="link">{{ a.name }}</a> <span class="muted">· {{ a.uploadedByName }} · {{ t(`portalDocs.review.${a.reviewStatus}`) }}</span></li>
            </ul>
          </div>
          <PortalDocumentUpload v-if="r.canReply" :project-id="r.projectId" :request-id="r.id" @uploaded="refresh" />
          <form v-if="r.canReply" class="flex flex-col gap-2" v-submit="send">
            <label class="form-control"><span class="label">{{ t('portalRequests.reply') }}</span>
              <textarea v-model="reply" required maxlength="5000" rows="3" class="textarea textarea-sm w-full" />
            </label>
            <div><button class="btn btn-sm btn-primary" :disabled="busy">{{ t('comments.send') }}</button></div>
          </form>
          <p v-else class="text-sm muted">{{ t('portalRequests.cannotReply') }}</p>
        </div>
      </section>
    </template>
  </div>
</template>
