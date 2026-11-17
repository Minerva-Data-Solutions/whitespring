<script setup lang="ts">
// A client's timeline (clients-pipeline 03): meetings, calls, notes and pasted emails, mixed with stage changes,
// newest first. Logging asks when, who took part and what was said; a new contact can be added on the spot.
interface Person { id: string, name: string }
interface Activity { id: string, kind: 'meeting' | 'call' | 'note' | 'email', occurredAt: string, subject: string | null, body: string, bodyHtml: string, emailDirection: 'received' | 'sent' | null, users: Person[], contacts: Person[], authorName: string, authorKind: string, canEdit: boolean, version: number }
interface StageChange { at: string, from: string | null, to: string | null, reason: string | null, actorName: string | null }

const props = defineProps<{ clientId: string, contacts: Person[], reloadClient: () => Promise<unknown> }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const KINDS = ['meeting', 'call', 'note', 'email'] as const
const filter = ref<'' | typeof KINDS[number]>('')
// Exposed before the first `await` (Vue drops what is exposed after it); filled once the fetches exist.
const reload = { list: async () => {}, stages: async () => {} }
defineExpose({ refresh: () => reload.list(), refreshStages: () => reload.stages() })
const { data: acts, refresh, error } = await useFetch<Activity[]>(`/api/v1/clients/${props.clientId}/activities`, { query: computed(() => ({ kind: filter.value || undefined })), default: () => [] })
const { data: stages, refresh: refreshStages } = await useFetch<StageChange[]>(`/api/v1/clients/${props.clientId}/stage-history`, { default: () => [] })
const { data: people } = await useFetch<{ id: string, name: string, kind: string }[]>('/api/v1/users', { default: () => [] })
const persons = computed(() => people.value.filter(p => p.kind !== 'agent'))
const emit = defineEmits<{ stepCreated: [] }>()
reload.list = async () => { await refresh() }
reload.stages = async () => { await refreshStages() }

const items = computed(() => [
  ...acts.value.map(a => ({ type: 'activity' as const, at: a.occurredAt, a })),
  ...(filter.value ? [] : stages.value.map(s => ({ type: 'stage' as const, at: s.at, s }))),
].sort((x, y) => y.at.localeCompare(x.at)))

const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }
const blank = () => ({ kind: 'meeting' as typeof KINDS[number], occurredAt: nowLocal(), subject: '', body: '', emailDirection: 'received' as 'received' | 'sent', userIds: [] as string[], contactIds: [] as string[], next: { title: '', dueDate: '', dueTime: '', assigneeId: '' } })
const form = reactive(blank())
const open = ref(false)
const newContact = ref('')
const saving = ref(false)
const fmt = (iso: string) => new Date(iso).toLocaleString('ca', { dateStyle: 'medium', timeStyle: 'short' })
const toggle = (list: string[], id: string) => { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1); else list.push(id) }

async function addContact() {
  const name = newContact.value.trim()
  if (!name) return
  try {
    const c = await $fetch<{ id: string }>(`/api/v1/clients/${props.clientId}/contacts` as string, { method: 'POST', body: { name } })
    form.contactIds.push(c.id)
    newContact.value = ''
    await props.reloadClient()
  }
  catch (e) { toasts.error(e) }
}
async function save() {
  saving.value = true
  try {
    await $fetch(`/api/v1/clients/${props.clientId}/activities` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: { kind: form.kind, occurredAt: new Date(form.occurredAt).toISOString(), subject: form.subject || null, body: form.body, emailDirection: form.kind === 'email' ? form.emailDirection : null, userIds: form.userIds, contactIds: form.contactIds, nextStep: form.next.title ? { title: form.next.title, dueDate: form.next.dueDate, dueTime: form.next.dueTime || null, assigneeId: form.next.assigneeId || null } : null },
    })
    const withStep = !!form.next.title
    Object.assign(form, blank())
    open.value = false
    toasts.success(t('common.saved'))
    await refresh()
    if (withStep) emit('stepCreated')
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}

const editing = reactive({ id: '', subject: '', body: '' })
function startEdit(a: Activity) { Object.assign(editing, { id: a.id, subject: a.subject ?? '', body: a.body }) }
async function saveEdit(a: Activity) {
  try {
    await $fetch(`/api/v1/activities/${a.id}` as string, { method: 'PATCH', body: { version: a.version, subject: editing.subject || null, body: editing.body } })
    editing.id = ''
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function archive(a: Activity) {
  if (!await confirm({ title: t('activity.archiveTitle'), text: t('activity.archiveText'), confirmLabel: t('activity.archive') })) return
  try { await $fetch(`/api/v1/activities/${a.id}/archive` as string, { method: 'POST', body: { version: a.version } }); await refresh() }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section class="card bg-base-100 lg:col-span-2" aria-labelledby="h-timeline">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-center gap-3">
        <h2 id="h-timeline" class="card-title mr-auto">{{ t('activity.title') }}</h2>
        <label class="flex items-center gap-2 text-sm"><span>{{ t('activity.filter') }}</span>
          <select v-model="filter" class="select select-sm w-auto">
            <option value="">{{ t('common.all') }}</option>
            <option v-for="k in KINDS" :key="k" :value="k">{{ t(`activity.kind.${k}`) }}</option>
          </select>
        </label>
        <button type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="open" aria-controls="new-activity" @click="open = !open"><AppIcon name="plus" :size="16" />{{ t('activity.log') }}</button>
      </div>

      <form v-if="open" id="new-activity" class="grid sm:grid-cols-2 gap-4 border border-[var(--line)] rounded-box p-4" v-submit="save">
        <fieldset class="sm:col-span-2 flex flex-wrap gap-x-4 gap-y-2" :disabled="saving">
          <legend class="label">{{ t('activity.kindLabel') }}</legend>
          <label v-for="k in KINDS" :key="k" class="flex items-center gap-2 text-sm"><input v-model="form.kind" type="radio" name="activity-kind" :value="k" class="radio radio-sm"> {{ t(`activity.kind.${k}`) }}</label>
        </fieldset>
        <label class="form-control"><span class="label">{{ t('activity.when') }}</span><input v-model="form.occurredAt" type="datetime-local" required class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('activity.subject') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.subject" maxlength="300" class="input input-sm w-full"></label>
        <fieldset v-if="form.kind === 'email'" class="sm:col-span-2 flex gap-4">
          <legend class="label">{{ t('activity.direction') }}</legend>
          <label class="flex items-center gap-2 text-sm"><input v-model="form.emailDirection" type="radio" value="received" class="radio radio-sm"> {{ t('activity.received') }}</label>
          <label class="flex items-center gap-2 text-sm"><input v-model="form.emailDirection" type="radio" value="sent" class="radio radio-sm"> {{ t('activity.sent') }}</label>
        </fieldset>
        <fieldset v-if="form.kind === 'meeting' || form.kind === 'call'" class="flex flex-wrap gap-x-4 gap-y-1">
          <legend class="label">{{ t('activity.team') }}</legend>
          <label v-for="p in persons" :key="p.id" class="flex items-center gap-2 text-sm"><input type="checkbox" class="checkbox checkbox-sm" :checked="form.userIds.includes(p.id)" @change="toggle(form.userIds, p.id)"> {{ p.name }}</label>
        </fieldset>
        <fieldset v-if="form.kind === 'meeting' || form.kind === 'call'" class="flex flex-col gap-1">
          <legend class="label">{{ t('activity.contacts') }}</legend>
          <label v-for="c in contacts" :key="c.id" class="flex items-center gap-2 text-sm"><input type="checkbox" class="checkbox checkbox-sm" :checked="form.contactIds.includes(c.id)" @change="toggle(form.contactIds, c.id)"> {{ c.name }}</label>
          <div class="flex gap-2 mt-1">
            <input v-model="newContact" class="input input-sm flex-1" :placeholder="t('activity.newContact')" :aria-label="t('activity.newContact')" @keydown.enter.prevent="addContact">
            <button type="button" class="btn btn-sm" @click="addContact">{{ t('common.add') }}</button>
          </div>
        </fieldset>
        <label class="form-control sm:col-span-2"><span class="label">{{ form.kind === 'email' ? t('activity.pasted') : t('activity.body') }}</span><textarea v-model="form.body" required rows="5" maxlength="20000" class="textarea textarea-sm w-full" /></label>
        <fieldset class="sm:col-span-2 flex flex-col gap-2">
          <legend class="label">{{ t('nextStep.andNow') }} <span class="font-normal muted">({{ t('common.optional') }})</span></legend>
          <NextStepFields v-model="form.next" :persons="persons" />
        </fieldset>
        <div class="sm:col-span-2 flex gap-2">
          <button class="btn btn-primary btn-sm" :disabled="saving">{{ t('common.save') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="open = false">{{ t('common.cancel') }}</button>
        </div>
      </form>

      <LoadError v-if="error" @retry="refresh()" />
      <p v-else-if="!items.length" class="text-sm muted">{{ t('activity.empty') }}</p>
      <ol v-else class="flex flex-col gap-3">
        <li v-for="it in items" :key="it.type === 'activity' ? it.a.id : `s-${it.at}`" class="border-l-2 border-[var(--line)] pl-4">
          <template v-if="it.type === 'stage'">
            <p class="text-sm"><span class="muted">{{ fmt(it.at) }} ·</span> {{ t('activity.stageChange', { from: it.s.from ? t(`pipeline.stage.${it.s.from}`) : '—', to: it.s.to ? t(`pipeline.stage.${it.s.to}`) : '—' }) }}<template v-if="it.s.reason"> ({{ t(`pipeline.reason.${it.s.reason}`) }})</template><template v-if="it.s.actorName"> · {{ it.s.actorName }}</template></p>
          </template>
          <article v-else :aria-labelledby="`act-${it.a.id}`" class="flex flex-col gap-1">
            <h3 :id="`act-${it.a.id}`" class="text-sm font-semibold">
              {{ t(`activity.kind.${it.a.kind}`) }}<template v-if="it.a.kind === 'email' && it.a.emailDirection"> {{ t(`activity.${it.a.emailDirection}`).toLowerCase() }}</template><template v-if="it.a.subject">: {{ it.a.subject }}</template>
            </h3>
            <p class="text-meta muted">{{ fmt(it.a.occurredAt) }} · {{ it.a.authorName }}<template v-if="it.a.users.length || it.a.contacts.length"> · {{ [...it.a.users, ...it.a.contacts].map(p => p.name).join(', ') }}</template></p>
            <form v-if="editing.id === it.a.id" class="flex flex-col gap-2" v-submit="() => saveEdit(it.a)">
              <label class="form-control"><span class="label">{{ t('activity.subject') }}</span><input v-model="editing.subject" maxlength="300" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('activity.body') }}</span><textarea v-model="editing.body" required rows="4" class="textarea textarea-sm w-full" /></label>
              <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="editing.id = ''">{{ t('common.cancel') }}</button></div>
            </form>
            <div v-else class="prose prose-sm max-w-none" v-html="it.a.bodyHtml" />
            <div v-if="it.a.canEdit && editing.id !== it.a.id" class="flex gap-2">
              <button type="button" class="btn btn-ghost btn-xs" @click="startEdit(it.a)" :aria-label="`${t('common.edit')}: ${t(`activity.kind.${it.a.kind}`)} ${fmt(it.a.occurredAt)}`">{{ t('common.edit') }}</button>
              <button type="button" class="btn btn-ghost btn-xs" @click="archive(it.a)" :aria-label="`${t('activity.archive')}: ${t(`activity.kind.${it.a.kind}`)} ${fmt(it.a.occurredAt)}`">{{ t('activity.archive') }}</button>
            </div>
          </article>
        </li>
      </ol>
    </div>
  </section>
</template>
