<script setup lang="ts">
// A client's «Activitat» (v0.38.0 visual-redesign OR-12, from clients-pipeline 03): the server's feed — meetings, calls,
// notes and pasted emails mixed with what happened (stage moves, steps done or cancelled, offers sent, won or lost) —,
// newest first: the latest one, and the rest on demand. «Reunió», «Trucada», «Nota» and «Correu» open the log form with
// that kind; an event the server can still revert has «Desfés».
interface Person { id: string, name: string }
interface Activity { id: string, kind: 'meeting' | 'call' | 'note' | 'email', occurredAt: string, subject: string | null, body: string, bodyHtml: string, emailDirection: 'received' | 'sent' | null, users: Person[], contacts: Person[], authorName: string, authorKind: string, canEdit: boolean, version: number }
interface Event { action: string, resourceId: string, from: string | null, to: string | null, reason: string | null, title: string | null, note: string | null, undo: boolean, noteActivity: Activity | null }
type Item = { type: 'activity', id: string, at: string, authorName: string, activity: Activity } | { type: 'event', id: string, at: string, authorName: string | null, event: Event }

const props = defineProps<{ clientId: string, contacts: Person[], reloadClient: () => Promise<unknown> }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const KINDS = ['meeting', 'call', 'note', 'email'] as const
// Exposed before the first `await` (Vue drops what is exposed after it); filled once the fetches exist.
const reload = { list: async () => {} }
defineExpose({ refresh: () => reload.list() })
const [{ data: feed, refresh, error }, { data: people }] = await Promise.all([
  useRead<{ total: number, items: Item[] }>(`/api/v1/clients/${props.clientId}/feed`, { query: { limit: 100 }, default: () => ({ total: 0, items: [] }) }),
  useRead<{ id: string, name: string, kind: string }[]>('/api/v1/users', { default: () => [] }),
])
const persons = computed(() => people.value.filter(p => p.kind !== 'agent'))
const emit = defineEmits<{ stepCreated: [], changed: [] }>()
reload.list = async () => { await refresh() }
const all = ref(false)
const items = computed(() => (all.value ? feed.value.items : feed.value.items.slice(0, 1)))
const stageName = (s: string | null) => (s ? t(`pipeline.stage.${s}`) : '—')
/** What an event says, in one line (its note, if any, goes below). */
function said(e: Event) {
  if (e.action === 'stage') return t('crm.feed.stage', { from: stageName(e.from), to: stageName(e.to) }) + (e.reason ? ` · ${t(`pipeline.reason.${e.reason}`)}` : '')
  return t(`crm.feed.${e.action}`, { title: e.title ?? '' }) + (e.action === 'offer_lost' && e.reason ? ` · ${t(`pipeline.reason.${e.reason}`)}` : '')
}
const ICON = { stage: 'swap', step_done: 'check', step_cancelled: 'close', step_converted: 'right', offer_sent: 'right', offer_won: 'check', offer_lost: 'close' } as const
const KIND_ICON = { meeting: 'clients', call: 'chat', note: 'edit', email: 'inbox' } as const
async function undo(it: Item & { type: 'event' }) {
  try {
    await $fetch(`/api/v1/clients/${props.clientId}/feed/${it.id}/undo` as string, { method: 'POST' })
    toasts.success(t('crm.feed.undone', { what: said(it.event) }))
    await refresh()
    emit('changed')
  }
  catch (e) { toasts.error(e) }
}
function logKind(k: typeof KINDS[number]) {
  if (open.value && form.kind === k) { open.value = false; return }
  Object.assign(form, blank(), { kind: k })
  open.value = true
}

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
    emit('changed')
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
  // (archiving is confirmed, then the feed reloads)
  if (!await confirm({ title: t('activity.archiveTitle'), text: t('activity.archiveText'), confirmLabel: t('activity.archive') })) return
  try { await $fetch(`/api/v1/activities/${a.id}/archive` as string, { method: 'POST', body: { version: a.version } }); await refresh() }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="h-act">
    <div class="flex flex-wrap items-center gap-2">
      <h2 id="h-act" class="text-lg font-bold mr-auto">{{ t('activity.title') }} <span v-if="feed.total" class="muted font-normal text-sm">· {{ feed.total }}</span></h2>
    </div>
    <div class="flex flex-wrap gap-1.5" role="group" :aria-label="t('activity.log')">
      <button v-for="k in KINDS" :key="k" type="button" class="btn btn-sm gap-1.5" :class="{ 'pick-on': open && form.kind === k }" :aria-expanded="open && form.kind === k" aria-controls="new-activity" @click="logKind(k)"><AppIcon name="plus" :size="14" />{{ t(`activity.kind.${k}`) }}</button>
    </div>
      <form v-if="open" id="new-activity" class="unfold grid sm:grid-cols-2 gap-4 border border-[var(--line)] rounded-box p-4 bg-base-100" v-submit="save">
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
      <p v-else-if="!feed.items.length" class="text-sm muted">{{ t('activity.empty') }}</p>
      <ol v-else id="client-feed" class="flex flex-col gap-3">
        <li v-for="it in items" :key="it.id" class="flex gap-3">
          <span class="mt-0.5 size-7 shrink-0 rounded-full border border-(--edge) grid place-items-center bg-base-200" aria-hidden="true"><AppIcon :name="it.type === 'event' ? ICON[it.event.action as keyof typeof ICON] ?? 'swap' : KIND_ICON[it.activity.kind]" :size="14" /></span>
          <div v-if="it.type === 'event'" class="flex flex-col gap-0.5 min-w-0 flex-1">
            <p class="text-sm"><span class="font-semibold">{{ said(it.event) }}</span></p>
            <!-- A step's note is an activity of its own: its author (or an admin) corrects or archives it here. -->
            <form v-if="it.event.noteActivity && editing.id === it.event.noteActivity.id" class="flex flex-col gap-2" v-submit="() => saveEdit(it.event.noteActivity!)">
              <label class="form-control"><span class="label">{{ t('activity.body') }}</span><textarea v-model="editing.body" required rows="3" class="textarea textarea-sm w-full" /></label>
              <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="editing.id = ''">{{ t('common.cancel') }}</button></div>
            </form>
            <p v-else-if="it.event.note" class="text-sm border-l-2 border-(--line) pl-2 whitespace-pre-line">{{ it.event.note }}</p>
            <p class="text-meta muted flex flex-wrap items-center gap-x-2">{{ fmt(it.at) }}<template v-if="it.authorName"> · {{ it.authorName }}</template>
              <button v-if="it.event.undo" type="button" class="link font-semibold" :aria-label="`${t('crm.undo')}: ${said(it.event)}`" @click="undo(it)">{{ t('crm.undo') }}</button>
              <template v-if="it.event.noteActivity?.canEdit && editing.id !== it.event.noteActivity.id">
                <button type="button" class="link" :aria-label="`${t('common.edit')}: ${t('activity.kind.note')} · ${said(it.event)}`" @click="startEdit(it.event.noteActivity)">{{ t('common.edit') }}</button>
                <button type="button" class="link" :aria-label="`${t('activity.archive')}: ${t('activity.kind.note')} · ${said(it.event)}`" @click="archive(it.event.noteActivity)">{{ t('activity.archive') }}</button>
              </template>
            </p>
          </div>
          <article v-else-if="it.type === 'activity'" :aria-labelledby="`act-${it.activity.id}`" class="flex flex-col gap-1 min-w-0 flex-1">
            <h3 :id="`act-${it.activity.id}`" class="text-sm font-semibold">
              {{ t(`activity.kind.${it.activity.kind}`) }}<template v-if="it.activity.kind === 'email' && it.activity.emailDirection"> {{ t(`activity.${it.activity.emailDirection}`).toLowerCase() }}</template><template v-if="it.activity.subject">: {{ it.activity.subject }}</template>
            </h3>
            <p class="text-meta muted">{{ fmt(it.activity.occurredAt) }} · {{ it.activity.authorName }}<template v-if="it.activity.users.length || it.activity.contacts.length"> · {{ [...it.activity.users, ...it.activity.contacts].map(p => p.name).join(', ') }}</template></p>
            <form v-if="editing.id === it.activity.id" class="flex flex-col gap-2" v-submit="() => saveEdit(it.activity)">
              <label class="form-control"><span class="label">{{ t('activity.subject') }}</span><input v-model="editing.subject" maxlength="300" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('activity.body') }}</span><textarea v-model="editing.body" required rows="4" class="textarea textarea-sm w-full" /></label>
              <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="editing.id = ''">{{ t('common.cancel') }}</button></div>
            </form>
            <div v-else class="prose prose-sm max-w-none" v-html="it.activity.bodyHtml" />
            <div v-if="it.activity.canEdit && editing.id !== it.activity.id" class="flex gap-2">
              <button type="button" class="btn btn-ghost btn-xs" @click="startEdit(it.activity)" :aria-label="`${t('common.edit')}: ${t(`activity.kind.${it.activity.kind}`)} ${fmt(it.activity.occurredAt)}`">{{ t('common.edit') }}</button>
              <button type="button" class="btn btn-ghost btn-xs" @click="archive(it.activity)" :aria-label="`${t('activity.archive')}: ${t(`activity.kind.${it.activity.kind}`)} ${fmt(it.activity.occurredAt)}`">{{ t('activity.archive') }}</button>
            </div>
          </article>
        </li>
      </ol>
      <button v-if="feed.items.length > 1" type="button" class="link self-start text-sm font-semibold" :aria-expanded="all" aria-controls="client-feed" @click="all = !all">{{ all ? t('crm.feed.onlyLatest') : t('crm.feed.showMore', { n: feed.items.length - 1 }, feed.items.length - 1) }}</button>
  </section>
</template>
