<script setup lang="ts">
// The changes taken from a pasted transcript (assistant-transcripts 04): grouped by client or project, each with a box,
// the value before and the proposed one, and the sentence it comes from. Amounts, what the client sees, «lost» and an
// uncertain record start unticked; an uncertain record is chosen here. Nothing runs until «Apply the ticked ones»; then
// each row says how it ended.
export interface ChangeItem {
  id: string, position: number, kind: string, quote: string, group: string | null,
  target: { type: 'client' | 'project', id: string | null, label: string | null } | null, candidates: { id: string, label: string }[],
  current: { stage?: string } | null, draft: Record<string, string | null>, operation: string, args: Record<string, unknown>,
  problems: string[], selected: boolean, status: 'pending' | 'applied' | 'failed' | 'skipped', result: { code?: string } | null, version: number
}
export interface ChangeSet { id: string, threadId: string, status: 'open' | 'applied' | 'partial' | 'discarded', version: number, items: ChangeItem[] }

const props = defineProps<{ set: ChangeSet }>()
const emit = defineEmits<{ changed: [set: ChangeSet] }>()
const { t, te } = useI18n()
const toasts = useToasts()
const busy = ref(false)
const editing = ref<string | null>(null)
const draftText = reactive({ title: '', body: '' })
const announce = ref('')

const open = computed(() => props.set.status === 'open')
const groups = computed(() => {
  const out = new Map<string, { label: string, items: ChangeItem[] }>()
  for (const i of props.set.items) {
    const key = i.target ? `${i.target.type}:${i.target.id ?? `?${i.id}`}` : 'me'
    const label = i.target ? (i.target.label ?? t('assistant.chooseTarget')) : t('assistant.forMe')
    if (!out.has(key)) out.set(key, { label, items: [] })
    out.get(key)!.items.push(i)
  }
  return [...out.values()]
})
// Everything I can see, for a record the transcript did not name clearly (read from the API, as me).
const lists = reactive<{ client: { id: string, label: string }[] | null, project: { id: string, label: string }[] | null }>({ client: null, project: null })
async function loadOptions(i: ChangeItem) {
  const type = i.target?.type
  if (!type || i.candidates.length || lists[type]) return
  try {
    const rows = await $fetch<{ id: string, name: string }[]>(type === 'client' ? '/api/v1/clients' : '/api/v1/projects')
    lists[type] = rows.map(r => ({ id: r.id, label: r.name }))
  }
  catch (e) { toasts.error(e) }
}
const optionsFor = (i: ChangeItem) => (i.candidates.length ? i.candidates : (i.target ? lists[i.target.type] ?? [] : []))
onMounted(() => { for (const i of props.set.items) if (i.target && !i.target.id) void loadOptions(i) })

const ticked = computed(() => props.set.items.filter(i => i.selected && i.status === 'pending'))
const stage = (s?: string | null) => (s ? t(`pipeline.stage.${s}`) : '—')
const errorText = (code: string) => (te(`errors.${code}`) ? t(`errors.${code}`) : t('errors.generic'))

function summary(i: ChangeItem) {
  const d = i.draft
  switch (i.kind) {
    case 'stage': return `${stage(i.current?.stage)} → ${stage(d.stage)}`
    case 'meeting': case 'note': return [d.title, d.body].filter(Boolean).join(' — ')
    case 'plannedProject': return [d.title, d.amount ? `${t('assistant.amount')}: ${d.amount}` : null, d.date].filter(Boolean).join(' · ')
    default: return [d.title, d.assignee ? `${t('assistant.who')}: ${d.assignee}` : null, d.date ? `${t('assistant.due')}: ${d.date}` : null].filter(Boolean).join(' · ')
  }
}

async function patch(i: ChangeItem, body: Record<string, unknown>) {
  busy.value = true
  try { emit('changed', await $fetch<ChangeSet>(`/api/v1/assistant/change-items/${i.id}` as string, { method: 'PATCH', body: { version: i.version, ...body } })) }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
/** A box of a group ticks or unticks the whole group: they go together. */
async function toggle(i: ChangeItem, value: boolean) {
  const same = i.group ? props.set.items.filter(o => o.group === i.group && o.status === 'pending') : [i]
  for (const o of same) await patch(props.set.items.find(x => x.id === o.id) ?? o, { selected: value })
}
function startEdit(i: ChangeItem) {
  editing.value = i.id
  draftText.title = i.draft.title ?? ''
  draftText.body = i.draft.body ?? ''
}
async function saveEdit(i: ChangeItem) {
  await patch(i, { fields: { title: draftText.title || null, ...(i.kind === 'meeting' || i.kind === 'note' ? { body: draftText.body || null } : {}) } })
  editing.value = null
}

async function apply() {
  busy.value = true
  try {
    const done = await $fetch<ChangeSet>(`/api/v1/assistant/change-sets/${props.set.id}/apply` as string, { method: 'POST', body: { itemIds: ticked.value.map(i => i.id), version: props.set.version } })
    const ok = done.items.filter(i => i.status === 'applied').length
    const ko = done.items.filter(i => i.status === 'failed').length
    announce.value = ko ? t('assistant.partial', { ok, ko }) : t('assistant.applied')
    if (ko) toasts.error(announce.value)
    else toasts.success(announce.value)
    emit('changed', done)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
</script>

<template>
  <section class="rounded-box border border-base-300 bg-base-100 p-3 flex flex-col gap-3 text-sm" :aria-labelledby="`cs-${set.id}`">
    <p :id="`cs-${set.id}`" class="font-semibold">{{ t('assistant.changes') }}</p>
    <div class="sr-only" role="status" aria-live="polite">{{ announce }}</div>
    <p v-if="!set.items.length" class="muted">{{ t('assistant.noChanges') }}</p>
    <div v-for="(g, gi) in groups" :key="gi" class="flex flex-col gap-2" role="group" :aria-label="g.label">
      <p class="text-xs font-semibold muted">{{ g.label }}</p>
      <ul class="flex flex-col gap-2">
        <li v-for="i in g.items" :key="i.id" class="flex gap-2 items-start">
          <input
            :id="`ci-${i.id}`" type="checkbox" class="checkbox checkbox-sm mt-0.5" :checked="i.selected"
            :disabled="!open || busy || i.status !== 'pending' || i.problems.includes('target_required')"
            @change="toggle(i, ($event.target as HTMLInputElement).checked)"
          >
          <div class="flex-1 min-w-0 flex flex-col gap-1">
            <label :for="`ci-${i.id}`" class="cursor-pointer">
              <span class="font-semibold">{{ t(`assistant.kinds.${i.kind}`) }}</span>
              <span v-if="i.group" class="badge badge-xs ml-1">{{ t('assistant.group') }}</span>:
              <span class="break-words">{{ summary(i) }}</span>
            </label>
            <details class="text-xs">
              <summary class="cursor-pointer muted inline-flex items-center min-h-6">{{ t('assistant.because') }}</summary>
              <blockquote class="border-l-2 border-base-300 pl-2 italic break-words">{{ i.quote }}</blockquote>
            </details>
            <!-- The record: chosen among the candidates, or among all I can see when none fits; it can also be changed. -->
            <details v-if="open && i.status === 'pending' && i.target" class="text-xs" :open="!i.target.id || undefined" @toggle="loadOptions(i)">
              <summary class="cursor-pointer inline-flex items-center min-h-6">{{ i.target.id ? t('assistant.changeTarget', { name: i.target.label }) : t('assistant.chooseTarget') }}</summary>
              <label class="form-control mt-1">
                <span class="sr-only">{{ t('assistant.chooseTarget') }}</span>
                <select class="select select-xs w-full max-w-xs" :disabled="busy" @change="patch(i, { targetId: ($event.target as HTMLSelectElement).value, selected: true })">
                  <option value="" selected disabled>{{ t('assistant.choose') }}</option>
                  <option v-for="c in optionsFor(i)" :key="c.id" :value="c.id">{{ c.label }}</option>
                </select>
              </label>
            </details>
            <p v-for="p in i.problems.filter(x => x !== 'target_required')" :key="p" class="text-xs text-error">{{ errorText(p) }}</p>
            <label v-if="open && i.status === 'pending' && i.kind === 'stage' && i.draft.stage === 'lost'" class="form-control">
              <span class="label text-xs">{{ t('pipeline.lostReason') }}</span>
              <select class="select select-xs w-full max-w-xs" :value="i.draft.lostReason ?? ''" :disabled="busy" @change="patch(i, { fields: { lostReason: ($event.target as HTMLSelectElement).value || null } })">
                <option value="" disabled>{{ t('assistant.choose') }}</option>
                <option v-for="r in ['price', 'timing', 'competitor', 'no_response', 'other']" :key="r" :value="r">{{ t(`pipeline.reason.${r}`) }}</option>
              </select>
            </label>
            <div v-if="open && i.status === 'pending' && editing !== i.id && i.kind !== 'stage'"><button type="button" class="btn btn-ghost btn-xs" :disabled="busy" @click="startEdit(i)">{{ t('assistant.editText') }}</button></div>
            <form v-if="editing === i.id" class="flex flex-col gap-1" @submit.prevent="saveEdit(i)">
              <label class="form-control"><span class="label text-xs">{{ t('assistant.titleLabel') }}</span><input v-model="draftText.title" class="input input-xs w-full" maxlength="300"></label>
              <label v-if="i.kind === 'meeting' || i.kind === 'note'" class="form-control"><span class="label text-xs">{{ t('assistant.kinds.' + i.kind) }}</span><textarea v-model="draftText.body" rows="3" class="textarea textarea-xs w-full" maxlength="20000" /></label>
              <div class="flex gap-1"><button type="submit" class="btn btn-xs btn-primary" :disabled="busy">{{ t('assistant.save') }}</button><button type="button" class="btn btn-xs btn-ghost" @click="editing = null">{{ t('common.cancel') }}</button></div>
            </form>
            <p v-if="i.status !== 'pending'" class="text-xs">
              <span class="badge badge-sm">{{ t(`assistant.itemStatus.${i.status}`) }}</span>
              <span v-if="i.status === 'failed' && i.result?.code" class="text-error ml-1">{{ errorText(i.result.code) }}</span>
            </p>
          </div>
        </li>
      </ul>
    </div>
    <div v-if="open && set.items.length"><button type="button" class="btn btn-primary btn-sm" :disabled="busy || !ticked.length" @click="apply">{{ busy ? t('assistant.applying') : t('assistant.apply', { n: ticked.length }) }}</button></div>
  </section>
</template>
