<script setup lang="ts">
// One client request: state (publish permission), the two threads kept apart, and linked tasks.
interface Detail {
  id: string, projectId: string, projectName: string, kind: 'question' | 'change' | 'issue', title: string, status: 'new' | 'in_progress' | 'resolved' | 'discarded'
  createdByName: string, createdByTeam: boolean, createdAt: string, version: number, body: string, closedReason: string | null
  comments: { id: string, audience: 'internal' | 'client', body: string, createdAt: string, authorName: string, fromClient: boolean }[]
  follows: { id: string, title: string } | null
  tasks: { id: string, title: string, status: string }[]
}
const { t } = useI18n()
const me = useMe()
const toasts = useToasts()
const id = String(useRoute().params.id)
const { data: r, error, refresh } = await useRead<Detail>(`/api/v1/requests/${id}`)
useHead({ title: () => r.value?.title ?? t('requests.title') })
const { when } = useFormat()
const badge = { new: 'badge-info', in_progress: 'badge-warning', resolved: 'badge-success', discarded: 'badge-ghost' } as const

const next = reactive({ status: '' as Detail['status'] | '', reason: '' })
watch(r, v => { if (v) { next.status = v.status; next.reason = v.closedReason ?? '' } }, { immediate: true })
async function saveStatus() {
  try {
    await $fetch(`/api/v1/requests/${id}`, { method: 'PATCH', body: { version: r.value!.version, status: next.status, reason: next.reason || null } })
    toasts.success(t('common.saved'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
}

const audience = ref<'client' | 'internal'>('client')
const message = ref('')
async function send() {
  try {
    await $fetch(`/api/v1/requests/${id}/comments` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { audience: audience.value, body: message.value } })
    message.value = ''
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
const shown = computed(() => (r.value?.comments ?? []).filter(c => c.audience === audience.value))

const taskTitle = ref('')
async function createTask() {
  try {
    await $fetch(`/api/v1/requests/${id}/tasks` as string, { method: 'POST', body: { title: taskTitle.value || null } })
    taskTitle.value = ''
    toasts.success(t('requests.taskCreated'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function unlink(taskId: string) {
  try { await $fetch(`/api/v1/requests/${id}/tasks/${taskId}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/requests', label: t('requests.title') }" @retry="refresh()" />
    <template v-else-if="r">
      <PageHeader :title="r.title" :back="{ to: '/requests', label: t('requests.title') }">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span class="badge badge-sm">{{ t(`requests.kind.${r.kind}`) }}</span>
          <span class="badge badge-sm" :class="badge[r.status]">{{ t(`requests.status.${r.status}`) }}</span>
          <NuxtLink :to="`/projects/${r.projectId}`" class="link link-hover font-medium">{{ r.projectName }}</NuxtLink>
          <span aria-hidden="true">·</span><span>{{ r.createdByName }}<template v-if="r.createdByTeam"> ({{ t('requests.byTeam') }})</template></span>
          <span aria-hidden="true">·</span><span>{{ when(r.createdAt) }}</span>
          <NuxtLink v-if="r.follows" :to="`/requests/${r.follows.id}`" class="link basis-full inline-flex items-center pointer-coarse:min-h-11 [overflow-wrap:anywhere]">{{ t('portal.chat.follows', { title: r.follows.title }) }}</NuxtLink>
        </div>
        <template #actions><TalkToAgent type="client_request" :id="r.id" :label="r.title" responsive /></template>
      </PageHeader>
      <div class="grid gap-6 lg:grid-cols-[1fr_22rem] items-start">
        <section class="card bg-base-100" aria-labelledby="h-conv">
          <div class="card-body gap-4">
            <h2 id="h-conv" class="sr-only">{{ t('requests.conversation') }}</h2>
            <p class="whitespace-pre-line rounded-field bg-base-200 border border-[var(--line)] px-4 py-3">{{ r.body }}</p>
            <div v-more role="tablist" class="tabs tabs-border" @keydown="tabKeydown($event, ['client', 'internal'] as const, audience, a => (audience = a))">
              <button v-for="a in (['client', 'internal'] as const)" :key="a" role="tab" class="tab" :class="{ 'tab-active': audience === a }" :aria-selected="audience === a" :tabindex="audience === a ? 0 : -1" @click="audience = a">
                {{ t(`requests.thread.${a}`) }} ({{ r.comments.filter(c => c.audience === a).length }})
              </button>
            </div>
            <p class="text-meta muted">{{ t(`requests.threadHelp.${audience}`) }}</p>
            <ul class="rows">
              <li v-for="c in shown" :key="c.id" class="flex gap-3 items-start">
                <AvatarDot :name="c.authorName" size="md" />
                <div class="min-w-0 flex-1">
                  <p class="text-sm flex flex-wrap items-center gap-x-2"><span class="font-semibold">{{ c.authorName }}</span><span v-if="c.fromClient" class="badge badge-sm">{{ t('comments.client') }}</span><span class="text-meta muted">{{ when(c.createdAt) }}</span></p>
                  <p class="whitespace-pre-line mt-0.5">{{ c.body }}</p>
                </div>
              </li>
              <li v-if="!shown.length" class="text-sm muted">{{ t('comments.empty') }}</li>
            </ul>
            <form v-if="audience === 'internal' || me?.canPublish" class="flex gap-3" v-submit="send">
              <textarea v-model="message" required maxlength="5000" rows="2" class="textarea textarea-sm flex-1" :aria-label="t(`requests.write.${audience}`)" :placeholder="t(`requests.write.${audience}`)" />
              <button class="btn btn-sm self-end">{{ t('comments.send') }}</button>
            </form>
          </div>
        </section>
        <div class="flex flex-col gap-6">
          <form v-if="me?.canPublish" class="card bg-base-100" v-submit="saveStatus">
            <div class="card-body gap-3">
              <h2 class="card-title">{{ t('common.status') }}</h2>
              <select v-model="next.status" class="select select-sm w-full" :aria-label="t('common.status')">
                <option v-for="s in ['new', 'in_progress', 'resolved', 'discarded']" :key="s" :value="s">{{ t(`requests.status.${s}`) }}</option>
              </select>
              <label v-if="next.status === 'resolved' || next.status === 'discarded'" class="form-control"><span class="label">{{ next.status === 'discarded' ? t('requests.reasonRequired') : t('requests.reasonOptional') }}</span>
                <textarea v-model="next.reason" :required="next.status === 'discarded'" maxlength="2000" rows="2" class="textarea textarea-sm w-full" />
              </label>
              <p class="text-meta muted">{{ t('requests.statusHelp') }}</p>
              <div><button class="btn btn-primary btn-sm" :disabled="next.status === r.status && (next.reason || '') === (r.closedReason ?? '')">{{ t('common.save') }}</button></div>
            </div>
          </form>
          <p v-else-if="r.closedReason" class="text-sm"><span class="muted">{{ t('requests.reasonShown') }}:</span> {{ r.closedReason }}</p>
          <section class="card bg-base-100" aria-labelledby="h-tasks">
            <div class="card-body gap-3">
              <h2 id="h-tasks" class="card-title">{{ t('requests.linkedTasks') }}</h2>
              <ul class="flex flex-col gap-2 text-sm">
                <li v-for="x in r.tasks" :key="x.id" class="flex items-center gap-2">
                  <NuxtLink :to="`/projects/${r.projectId}`" class="link link-hover flex-1 min-w-0 truncate">{{ x.title }}</NuxtLink>
                  <TaskStatusBadge :status="x.status" />
                  <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('requests.unlink')}: ${x.title}`" @click="unlink(x.id)">{{ t('requests.unlink') }}</button>
                </li>
                <li v-if="!r.tasks.length" class="muted">{{ t('requests.noTasks') }}</li>
              </ul>
              <form class="flex gap-2" v-submit="createTask">
                <input v-model="taskTitle" maxlength="300" class="input input-sm flex-1 min-w-0" :placeholder="r.title" :aria-label="t('requests.taskTitle')">
                <button class="btn btn-sm">{{ t('requests.createTask') }}</button>
              </form>
              <p class="text-meta muted">{{ t('requests.tasksHelp') }}</p>
            </div>
          </section>
        </div>
      </div>
    </template>
  </div>
</template>
