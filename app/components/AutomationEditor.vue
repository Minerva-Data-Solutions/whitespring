<script setup lang="ts">
// Guided rule editor (automatitzacions 04): every choice comes from GET /automations/catalog, so the form can only build
// what the server accepts. The server validates again and answers with the exact path of anything wrong.
interface CatalogField { field: string, kind: string, options: string[] | null }
type ParamKind = 'schedule' | 'days' | 'percent' | 'level' | null
interface CatalogEvent { type: string, group: string, hasTask: boolean, params: ParamKind, installationOnly: boolean, roles: string[], fields: CatalogField[], placeholders: string[] }
interface Catalog { events: CatalogEvent[], recipientRoles: string[], templates: { key: string, trigger: { type: string, params?: Params }, conditions: Cond[], actions: Act[] }[], limits: { actions: number, conditions: number } }
interface Cond { field: string, op: 'in' | 'not_in', values: (string | null)[] }
type Act = Record<string, any> & { kind: 'task.create' | 'task.update' | 'notify' | 'agent.message' | 'webhook' }
type Params = Record<string, any>
export interface Rule { id: string, name: string, description: string | null, scope: 'project' | 'installation', projectId: string | null, trigger: { type: string, params?: Params }, conditions: Cond[], actions: Act[], version: number }

const props = defineProps<{ projectId: string | null, rule: Rule | null }>()
const emit = defineEmits<{ saved: [rule: Rule], cancel: [], dirty: [dirty: boolean] }>()
const { t } = useI18n()
const toasts = useToasts()
const { data: cat } = await useFetch<Catalog>('/api/v1/automations/catalog')
const { data: people } = await useFetch<{ id: string, name: string, kind: string }[]>('/api/v1/users', { default: () => [] })
const persons = computed(() => people.value.filter(p => p.kind !== 'agent'))
// Agents to open a conversation with, and my open conversations (the rule runs as me, so only mine can be used).
const { data: allUsers } = await useFetch<{ id: string, name: string, kind: string, banned?: boolean | null }[]>('/api/v1/users', { query: { kind: 'all' }, default: () => [] })
const agents = computed(() => allUsers.value.filter(u => u.kind === 'agent' && !u.banned))
const { data: threads } = await useFetch<{ id: string, title: string }[]>('/api/v1/threads', { default: () => [] })
// Webhook destinations are added by admins; everyone sees the names of the enabled ones.
const { data: hooksAll } = await useFetch<{ id: string, name: string, status: string }[]>('/api/v1/webhooks', { default: () => [] })
const hooks = computed(() => hooksAll.value.filter(h => h.status === 'enabled'))

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const form = reactive({
  name: props.rule?.name ?? '',
  description: props.rule?.description ?? '',
  type: props.rule?.trigger.type ?? 'task.status_changed',
  params: clone(props.rule?.trigger.params ?? {}) as Params,
  conditions: clone(props.rule?.conditions ?? []) as Cond[],
  actions: clone(props.rule?.actions ?? [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: '' }]) as Act[],
})
const template = ref('')
// Unsaved edits: compared with the form as it settled after opening (defaults applied by the watchers below).
const settled = ref('')
onMounted(() => nextTick(() => { settled.value = JSON.stringify(form) }))
const dirty = computed(() => !!settled.value && JSON.stringify(form) !== settled.value)
useUnsavedForm(() => dirty.value)
watch(dirty, v => emit('dirty', v))
const event = computed(() => cat.value?.events.find(e => e.type === form.type))
const fieldDef = (f: string) => event.value?.fields.find(x => x.field === f)
// The people an event can name (catalogue): e.g. «Responsable de la tasca» only for task events, the sales owner for clients.
const roles = computed(() => event.value?.roles ?? [])
// Client events are not about a project: only installation rules can use them (and their templates).
const events = computed(() => (cat.value?.events ?? []).filter(e => !props.projectId || !e.installationOnly))
const templates = computed(() => (cat.value?.templates ?? []).filter(tpl => events.value.some(e => e.type === tpl.trigger.type)))
const uid = useId()
// Catalogue names have dots (task.created); i18n keys use underscores.
const k = (s: string) => s.replace(/\./g, '_')

watch(template, (key) => {
  const tpl = cat.value?.templates.find(x => x.key === key)
  if (!tpl) return
  form.type = tpl.trigger.type
  form.params = clone(tpl.trigger.params ?? {})
  form.conditions = clone(tpl.conditions)
  form.actions = clone(tpl.actions)
  if (!form.name) form.name = t(`automations.templates.${tpl.key}`)
})
// Trigger parameters (07): sensible defaults when the trigger needs a different kind.
const defaults: Record<Exclude<ParamKind, null>, Params> = { schedule: { frequency: 'daily', time: '09:00' }, days: { days: 1 }, percent: { percent: 80 }, level: { level: 'at_risk' } }
const fits = (p: Params, kind: ParamKind) => (kind === 'schedule' ? 'frequency' in p : kind === 'days' ? 'days' in p : kind === 'percent' ? 'percent' in p : kind === 'level' ? 'level' in p : !Object.keys(p).length)
// Changing the trigger drops conditions on fields it does not have, and parameters it does not use.
watch(() => form.type, () => {
  form.conditions = form.conditions.filter(c => fieldDef(c.field))
  const kind = event.value?.params ?? null
  if (!fits(form.params, kind)) form.params = kind ? clone(defaults[kind]) : {}
  for (const a of form.actions) {
    if (Array.isArray(a.roles)) a.roles = a.roles.filter((r: string) => roles.value.includes(r))
    if (a.assigneeRole && !roles.value.includes(a.assigneeRole)) a.assigneeRole = null
  }
})
function setFrequency(f: string) {
  form.params = { frequency: f, time: form.params.time ?? '09:00', ...(f === 'weekly' ? { weekdays: [1] } : f === 'monthly' ? { dayOfMonth: 1 } : {}) }
}
const weekdays = [1, 2, 3, 4, 5, 6, 7]

function optionLabel(kind: CatalogField['kind'], v: string) {
  if (kind === 'task_status') return t(`tasks.status.${v}`)
  if (kind === 'task_priority') return t(`tasks.priorities.${v}`)
  if (kind === 'actor_kind') return t(`automations.actorKinds.${v}`)
  if (kind === 'request_kind') return t(`requests.kind.${v}`)
  if (kind === 'request_status') return t(`requests.status.${v}`)
  if (kind === 'comment_resource') return t(`automations.commentResources.${v}`)
  if (kind === 'proposal_status') return t(`proposals.status.${v}`)
  if (kind === 'client_stage') return t(`pipeline.stage.${v}`)
  if (kind === 'lost_reason') return t(`pipeline.reason.${v}`)
  if (kind === 'planned_status') return t(`planned.status.${v}`)
  if (kind === 'activity_kind') return t(`activity.kind.${v}`)
  if (kind === 'goal_period') return t(`goals.${v}`)
  if (kind === 'goal_outcome') return t(`goals.outcomes.${v}`)
  if (kind === 'health_level') return t(`health.level.${v}`)
  return v
}
function addCondition() {
  const f = event.value?.fields[0]
  if (f) form.conditions.push({ field: f.field, op: 'in', values: [] })
}
function toggle(list: (string | null)[], v: string | null) {
  const i = list.indexOf(v)
  if (i >= 0) list.splice(i, 1)
  else list.push(v)
}
function setKind(a: Act, kind: Act['kind']) {
  for (const k of Object.keys(a)) delete a[k]
  Object.assign(a, kind === 'notify' ? { kind, userIds: [], roles: ['project_owner'], text: '' }
    : kind === 'task.create' ? { kind, title: '', priority: null, dueInDays: null }
      : kind === 'agent.message' ? { kind, agentId: null, threadId: null, title: '', text: '' }
        : kind === 'webhook' ? { kind, destinationId: hooks.value[0]?.id ?? '' } : { kind, status: null })
}
// One select for "who": none, a role of the event or a named person.
function assigneeValue(a: Act) { return a.assigneeRole ? `role:${a.assigneeRole}` : a.assigneeId ? `user:${a.assigneeId}` : '' }
function setAssignee(a: Act, v: string) {
  delete a.assigneeRole
  delete a.assigneeId
  if (v.startsWith('role:')) a.assigneeRole = v.slice(5)
  if (v.startsWith('user:')) a.assigneeId = v.slice(5)
}

function cleanParams(): Params {
  const p = form.params
  const kind = event.value?.params ?? null
  if (kind === 'days') return { days: Number(p.days) }
  if (kind === 'percent') return { percent: Number(p.percent) }
  if (kind === 'level') return { level: p.level === 'off_track' ? 'off_track' : 'at_risk' }
  if (kind === 'schedule') {
    return { frequency: p.frequency, time: p.time, ...(p.frequency === 'weekly' ? { weekdays: [...p.weekdays ?? []].sort() } : {}), ...(p.frequency === 'monthly' ? { dayOfMonth: Number(p.dayOfMonth) } : {}) }
  }
  return {}
}

// Empty choices mean "not set" (no change, nobody): they are left out of the request.
function payload() {
  const actions = form.actions.map((a) => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(a)) if (v !== undefined && v !== '' && v !== null) out[k] = v
    if (a.kind === 'task.create' && out.dueInDays != null) out.dueInDays = Number(out.dueInDays)
    return out
  })
  return { name: form.name, description: form.description || null, trigger: { type: form.type, params: cleanParams() }, conditions: form.conditions, actions }
}
const saving = ref(false)
async function save() {
  saving.value = true
  try {
    const rule = props.rule
      ? await $fetch<Rule>(`/api/v1/automations/${props.rule.id}` as string, { method: 'PATCH', body: { version: props.rule.version, ...payload() } })
      : await $fetch<Rule>('/api/v1/automations', {
          method: 'POST', headers: { 'Idempotency-Key': newKey() },
          body: { ...payload(), scope: props.projectId ? 'project' : 'installation', projectId: props.projectId },
        })
    toasts.success(props.rule ? t('common.saved') : t('automations.savedDisabled'))
    emit('saved', rule)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <form class="card bg-base-100 border border-base-300" :aria-labelledby="`${uid}-h`" @submit.prevent="save">
    <div class="card-body p-4 gap-4">
      <h2 :id="`${uid}-h`" class="font-semibold">{{ rule ? t('automations.edit') : t('automations.new') }}</h2>

      <div class="grid gap-3 md:grid-cols-2">
        <label class="form-control">
          <span class="label text-sm">{{ t('automations.name') }}</span>
          <input v-model="form.name" class="input input-sm w-full" required maxlength="120">
        </label>
        <label v-if="!rule" class="form-control">
          <span class="label text-sm">{{ t('automations.template') }}</span>
          <select v-model="template" class="select select-sm w-full">
            <option value="">{{ t('automations.templateNone') }}</option>
            <option v-for="tpl in templates" :key="tpl.key" :value="tpl.key">{{ t(`automations.templates.${tpl.key}`) }}</option>
          </select>
        </label>
        <label class="form-control md:col-span-2">
          <span class="label text-sm">{{ t('automations.description') }}</span>
          <input v-model="form.description" class="input input-sm w-full" maxlength="2000">
        </label>
      </div>

      <fieldset class="flex flex-col gap-2">
        <legend class="font-medium mb-1">{{ t('automations.when') }}</legend>
        <label class="form-control max-w-md">
          <span class="sr-only">{{ t('automations.when') }}</span>
          <select v-model="form.type" class="select select-sm w-full">
            <option v-for="e in events" :key="e.type" :value="e.type">{{ t(`automations.events.${k(e.type)}`) }}</option>
          </select>
        </label>
        <div v-if="event?.params" class="flex flex-wrap gap-3 items-end">
          <template v-if="event.params === 'schedule'">
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.frequency') }}</span>
              <select :value="form.params.frequency" class="select select-sm" @change="setFrequency(($event.target as HTMLSelectElement).value)">
                <option v-for="f in ['daily', 'weekly', 'monthly']" :key="f" :value="f">{{ t(`automations.frequencies.${f}`) }}</option>
              </select>
            </label>
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.time') }}</span>
              <input v-model="form.params.time" type="time" class="input input-sm" required>
            </label>
            <fieldset v-if="form.params.frequency === 'weekly'" class="flex flex-wrap gap-2">
              <legend class="text-xs mb-1">{{ t('automations.weekdays') }}</legend>
              <label v-for="d in weekdays" :key="d" class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-xs" :checked="form.params.weekdays?.includes(d)" @change="toggle(form.params.weekdays ??= [], d as never)"> {{ t(`automations.weekdayNames.${d}`) }}</label>
            </fieldset>
            <label v-if="form.params.frequency === 'monthly'" class="form-control">
              <span class="label text-xs">{{ t('automations.dayOfMonth') }}</span>
              <input v-model.number="form.params.dayOfMonth" type="number" min="1" max="31" class="input input-sm w-24" required>
            </label>
          </template>
          <label v-else-if="event.params === 'days'" class="form-control">
            <span class="label text-xs">{{ t('automations.days') }}</span>
            <input v-model.number="form.params.days" type="number" min="0" max="14" class="input input-sm w-24" required>
          </label>
          <label v-else-if="event.params === 'level'" class="form-control">
            <span class="label text-xs">{{ t('automations.healthLevel') }}</span>
            <select v-model="form.params.level" class="select select-sm">
              <option value="at_risk">{{ t('automations.healthLevels.at_risk') }}</option>
              <option value="off_track">{{ t('automations.healthLevels.off_track') }}</option>
            </select>
          </label>
          <label v-else class="form-control">
            <span class="label text-xs">{{ t('automations.percent') }}</span>
            <input v-model.number="form.params.percent" type="number" min="1" max="200" class="input input-sm w-24" required>
          </label>
        </div>
        <p v-if="event?.group === 'time' || event?.params === 'schedule'" class="text-xs opacity-70">{{ t('automations.timeHelp') }}</p>
      </fieldset>

      <fieldset v-if="event?.fields.length" class="flex flex-col gap-2">
        <legend class="font-medium mb-1">{{ t('automations.if') }}</legend>
        <p v-if="!form.conditions.length" class="text-sm opacity-70">{{ t('automations.noConditions') }}</p>
        <div v-for="(c, i) in form.conditions" :key="i" class="border border-base-300 rounded-sm p-3 flex flex-col gap-2">
          <div class="flex flex-wrap gap-2 items-end">
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.field') }}</span>
              <select v-model="c.field" class="select select-sm" @change="c.values = []">
                <option v-for="f in event?.fields ?? []" :key="f.field" :value="f.field">{{ t(`automations.fields.${k(f.field)}`) }}</option>
              </select>
            </label>
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.op') }}</span>
              <select v-model="c.op" class="select select-sm">
                <option value="in">{{ t('automations.ops.in') }}</option>
                <option value="not_in">{{ t('automations.ops.not_in') }}</option>
              </select>
            </label>
            <button type="button" class="btn btn-ghost btn-sm" @click="form.conditions.splice(i, 1)">{{ t('automations.remove') }}</button>
          </div>
          <fieldset class="flex flex-wrap gap-x-4 gap-y-1">
            <legend class="text-xs mb-1">{{ t('automations.values') }}</legend>
            <template v-if="fieldDef(c.field)?.kind === 'user'">
              <label class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-xs" :checked="c.values.includes(null)" @change="toggle(c.values, null)"> {{ t('automations.unassigned') }}</label>
              <label v-for="p in persons" :key="p.id" class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-xs" :checked="c.values.includes(p.id)" @change="toggle(c.values, p.id)"> {{ p.name }}</label>
            </template>
            <label v-for="o in fieldDef(c.field)?.options ?? []" v-else :key="o" class="flex items-center gap-1 text-sm">
              <input type="checkbox" class="checkbox checkbox-xs" :checked="c.values.includes(o)" @change="toggle(c.values, o)"> {{ optionLabel(fieldDef(c.field)!.kind, o) }}
            </label>
          </fieldset>
        </div>
        <button v-if="form.conditions.length < (cat?.limits.conditions ?? 10)" type="button" class="btn btn-ghost btn-sm self-start" @click="addCondition">{{ t('automations.addCondition') }}</button>
      </fieldset>

      <fieldset class="flex flex-col gap-2">
        <legend class="font-medium mb-1">{{ t('automations.then') }}</legend>
        <p class="text-xs opacity-70">{{ t('automations.placeholders', { list: (event?.placeholders ?? []).join(' ') }) }}</p>
        <div v-for="(a, i) in form.actions" :key="i" class="border border-base-300 rounded-sm p-3 flex flex-col gap-2">
          <div class="flex flex-wrap gap-2 items-end">
            <span class="badge badge-ghost num">{{ i + 1 }}</span>
            <label class="form-control">
              <span class="label text-xs sr-only">{{ t('automations.then') }} {{ i + 1 }}</span>
              <select :value="a.kind" class="select select-sm" @change="setKind(a, ($event.target as HTMLSelectElement).value as Act['kind'])">
                <option v-for="kind in (event?.hasTask ? ['notify', 'task.create', 'task.update', 'agent.message', 'webhook'] : ['notify', 'task.create', 'agent.message', 'webhook'])" :key="kind" :value="kind">{{ t(`automations.actions.${k(kind)}`) }}</option>
              </select>
            </label>
            <button v-if="form.actions.length > 1" type="button" class="btn btn-ghost btn-sm" @click="form.actions.splice(i, 1)">{{ t('automations.remove') }}</button>
          </div>

          <template v-if="a.kind === 'notify'">
            <fieldset class="flex flex-wrap gap-x-4 gap-y-1">
              <legend class="text-xs mb-1">{{ t('automations.people') }}</legend>
              <label v-for="r in roles" :key="r" class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-xs" :checked="a.roles.includes(r)" @change="toggle(a.roles, r)"> {{ t(`automations.roles.${r}`) }}</label>
              <label v-for="p in persons" :key="p.id" class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-xs" :checked="a.userIds.includes(p.id)" @change="toggle(a.userIds, p.id)"> {{ p.name }}</label>
            </fieldset>
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.text') }}</span>
              <input v-model="a.text" class="input input-sm w-full" required maxlength="200">
            </label>
          </template>

          <div v-else-if="a.kind === 'webhook'" class="flex flex-col gap-1">
            <label v-if="hooks.length" class="form-control max-w-md">
              <span class="label text-xs">{{ t('webhooks.destination') }}</span>
              <select v-model="a.destinationId" class="select select-sm w-full" required>
                <option v-for="h in hooks" :key="h.id" :value="h.id">{{ h.name }}</option>
              </select>
            </label>
            <p v-else class="text-sm text-warning-content">{{ t('webhooks.none') }}</p>
          </div>

          <div v-else-if="a.kind === 'agent.message'" class="grid gap-2 md:grid-cols-2">
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.agent') }}</span>
              <select v-model="a.agentId" class="select select-sm w-full" @change="a.agentId && (a.threadId = null)">
                <option :value="null">—</option>
                <option v-for="ag in agents" :key="ag.id" :value="ag.id">{{ ag.name }}</option>
              </select>
            </label>
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.thread') }}</span>
              <select v-model="a.threadId" class="select select-sm w-full" @change="a.threadId && (a.agentId = null)">
                <option :value="null">—</option>
                <option v-for="th in threads" :key="th.id" :value="th.id">{{ th.title }}</option>
              </select>
            </label>
            <label v-if="!a.threadId" class="form-control md:col-span-2">
              <span class="label text-xs">{{ t('automations.threadTitle') }}</span>
              <input v-model="a.title" class="input input-sm w-full" maxlength="200">
            </label>
            <label class="form-control md:col-span-2">
              <span class="label text-xs">{{ t('automations.message') }}</span>
              <textarea v-model="a.text" class="textarea textarea-sm w-full" rows="3" required maxlength="5000" />
            </label>
            <p v-if="!a.agentId && !a.threadId" class="text-xs text-warning-content md:col-span-2">{{ t('automations.chooseAgent') }}</p>
          </div>

          <div v-else class="grid gap-2 md:grid-cols-2">
            <label v-if="a.kind === 'task.create'" class="form-control md:col-span-2">
              <span class="label text-xs">{{ t('automations.taskTitle') }}</span>
              <input v-model="a.title" class="input input-sm w-full" required maxlength="200">
            </label>
            <label v-if="a.kind === 'task.update'" class="form-control">
              <span class="label text-xs">{{ t('common.status') }}</span>
              <select v-model="a.status" class="select select-sm w-full">
                <option :value="null">{{ t('automations.noChange') }}</option>
                <option v-for="s in ['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled']" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
              </select>
            </label>
            <label class="form-control">
              <span class="label text-xs">{{ t('tasks.priority') }}</span>
              <select v-model="a.priority" class="select select-sm w-full">
                <option :value="null">{{ a.kind === 'task.update' ? t('automations.noChange') : t('tasks.priorities.normal') }}</option>
                <option v-for="p in ['low', 'normal', 'high', 'urgent']" :key="p" :value="p">{{ t(`tasks.priorities.${p}`) }}</option>
              </select>
            </label>
            <label class="form-control">
              <span class="label text-xs">{{ t('automations.assignee') }}</span>
              <select :value="assigneeValue(a)" class="select select-sm w-full" @change="setAssignee(a, ($event.target as HTMLSelectElement).value)">
                <option value="">{{ a.kind === 'task.update' ? t('automations.noChange') : t('automations.nobody') }}</option>
                <option v-for="r in roles" :key="r" :value="`role:${r}`">{{ t(`automations.roles.${r}`) }}</option>
                <option v-for="p in persons" :key="p.id" :value="`user:${p.id}`">{{ p.name }}</option>
              </select>
            </label>
            <label v-if="a.kind === 'task.create'" class="form-control">
              <span class="label text-xs">{{ t('automations.dueInDays') }}</span>
              <input v-model="a.dueInDays" type="number" min="0" max="365" class="input input-sm w-full">
            </label>
          </div>
        </div>
        <button v-if="form.actions.length < (cat?.limits.actions ?? 5)" type="button" class="btn btn-ghost btn-sm self-start" @click="form.actions.push({ kind: 'notify', userIds: [], roles: ['project_owner'], text: '' })">{{ t('automations.addAction') }}</button>
      </fieldset>

      <div class="flex gap-2 justify-end">
        <button type="button" class="btn btn-ghost btn-sm" @click="emit('cancel')">{{ t('common.cancel') }}</button>
        <button class="btn btn-primary btn-sm" :disabled="saving">{{ t('common.save') }}</button>
      </div>
    </div>
  </form>
</template>
