<script setup lang="ts">
// A project template (project-templates OR-5): its structure, edited as lists — milestones and tasks with days from
// the start, roles instead of people — its contract and budget (amounts only with the finance permission), and its
// rules (created paused). Reordering uses «up» and «down» buttons, never drag and drop. Its creator or an admin edits,
// shares and archives it; the rest of the team reads it and uses it.
interface Tpl {
  id: string, name: string, description: string | null, createdByName: string, mine: boolean, canManage: boolean, shared: boolean, archived: boolean
  currency: string | null, contractType: 'fixed_price' | 'hourly' | 'hour_bank', billingIncrementMinutes: number, budgetMinutes: number | null
  agreedAmount?: string | null, hourlyAmount?: string | null, hourBank: { includedMinutes: number, monthlyFee?: string | null } | null
  roles: string[]
  milestones: { key: string, title: string, offsetDays: number | null }[]
  tasks: { key: string, parentKey: string | null, milestoneKey: string | null, title: string, description: string | null, priority: 'low' | 'normal' | 'high' | 'urgent', estimateMinutes: number | null, dueOffsetDays: number | null, role: string | null }[]
  automations: { id: string, name: string, rule: Record<string, unknown> }[]
  version: number
}
type Priority = Tpl['tasks'][number]['priority']
interface Role { uid: number, name: string, was: string | null }
interface DraftMilestone { key: string, title: string, offset: string }
interface DraftTask { key: string, parentKey: string, milestoneKey: string, title: string, description: string, priority: Priority, estimate: string, offset: string, roleUid: string }

const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const me = useMe()
const { confirm } = useConfirm()
const id = String(route.params.id)
const finance = computed(() => !!me.value?.canViewFinance)
const { data: tpl, refresh, error } = await useFetch<Tpl>(`/api/v1/project-templates/${id}`)
useHead({ title: () => tpl.value?.name ?? t('projectTemplates.title') })
const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const

const str = (n: number | null | undefined) => (n == null ? '' : String(n))
const hours = (m: number | null | undefined) => (m == null ? '' : String(Math.round((m / 60) * 100) / 100))
const toMinutes = (h: string) => (h.trim() === '' ? null : Math.round(Number(h.replace(',', '.')) * 60))
const toInt = (s: string) => (s.trim() === '' ? null : Math.trunc(Number(s)))
const amount = (s: string) => (s.trim() === '' ? null : toApiAmount(s))

let uid = 0
const draft = reactive({
  name: '', description: '', currency: '', contractType: 'fixed_price' as Tpl['contractType'], increment: 15, budgetHours: '',
  agreedAmount: '', hourlyAmount: '', bankHours: '', bankFee: '',
  roles: [] as Role[], milestones: [] as DraftMilestone[], tasks: [] as DraftTask[], automations: [] as Tpl['automations'],
})
const snapshot = ref('')
/** The version the draft was copied from: what a save says it builds on (a newer one on the server is a conflict). */
const baseVersion = ref(0)
/** Someone else changed the template while this draft had unsaved edits: the draft stays, the reader chooses. */
const conflict = ref(false)
function reset(x: Tpl) {
  const roles = x.roles.map(name => ({ uid: ++uid, name, was: name }))
  const roleUid = (name: string | null) => String(roles.find(r => r.name === name)?.uid ?? '')
  Object.assign(draft, {
    name: x.name, description: x.description ?? '', currency: x.currency ?? '', contractType: x.contractType, increment: x.billingIncrementMinutes,
    budgetHours: hours(x.budgetMinutes), agreedAmount: x.agreedAmount ?? '', hourlyAmount: x.hourlyAmount ?? '',
    bankHours: hours(x.hourBank?.includedMinutes), bankFee: x.hourBank?.monthlyFee ?? '',
    roles, automations: [...x.automations],
    milestones: x.milestones.map(m => ({ key: m.key, title: m.title, offset: str(m.offsetDays) })),
    tasks: x.tasks.map(k => ({ key: k.key, parentKey: k.parentKey ?? '', milestoneKey: k.milestoneKey ?? '', title: k.title, description: k.description ?? '', priority: k.priority, estimate: hours(k.estimateMinutes), offset: str(k.dueOffsetDays), roleUid: roleUid(k.role) })),
  })
  snapshot.value = JSON.stringify(draft)
  baseVersion.value = x.version
  conflict.value = false
}
const dirty = computed(() => snapshot.value !== '' && JSON.stringify(draft) !== snapshot.value)
// The draft follows the server only while it has no unsaved edits; otherwise what was typed is never overwritten.
watch(tpl, (x) => { if (x && !dirty.value) reset(x) }, { immediate: true })
const discard = useDiscard()
onBeforeRouteLeave(() => discard(dirty.value))
const onUnload = (e: BeforeUnloadEvent) => { if (dirty.value) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))
async function cancelEdits() { if (tpl.value && await discard(dirty.value)) reset(tpl.value) }
const editable = computed(() => !!tpl.value?.canManage && !tpl.value.archived)

// ---- lists (keys stay stable: tasks point to milestones and parents by key)
function nextKey(prefix: string, used: string[]) {
  let n = used.length + 1
  while (used.includes(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}
function move<T>(list: T[], i: number, by: -1 | 1) {
  const j = i + by
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
}
/** A new row takes the focus, so the keyboard goes straight to its first field. */
async function focusLast(list: string) {
  await nextTick()
  const inputs = document.querySelectorAll<HTMLInputElement>(`[data-list="${list}"] input:not([type=number])`)
  inputs[inputs.length - 1]?.focus()
}
function addRole() { draft.roles.push({ uid: ++uid, name: '', was: null }); void focusLast('roles') }
function removeRole(i: number) {
  const r = draft.roles[i]!
  draft.tasks.forEach((x) => { if (x.roleUid === String(r.uid)) x.roleUid = '' })
  draft.roles.splice(i, 1)
}
function addMilestone() { draft.milestones.push({ key: nextKey('m', draft.milestones.map(m => m.key)), title: '', offset: '' }); void focusLast('milestones') }
function removeMilestone(i: number) {
  const k = draft.milestones[i]!.key
  draft.tasks.forEach((x) => { if (x.milestoneKey === k) x.milestoneKey = '' })
  draft.milestones.splice(i, 1)
}
function addTask() {
  draft.tasks.push({ key: nextKey('t', draft.tasks.map(x => x.key)), parentKey: '', milestoneKey: '', title: '', description: '', priority: 'normal', estimate: '', offset: '', roleUid: '' })
  void focusLast('tasks')
}
function removeTask(i: number) {
  const k = draft.tasks[i]!.key
  draft.tasks.forEach((x) => { if (x.parentKey === k) x.parentKey = '' })
  draft.tasks.splice(i, 1)
}
/** A parent is a top-level task other than itself; a task with subtasks cannot become a subtask (one level). */
const parents = (x: DraftTask) => draft.tasks.filter(p => p.key !== x.key && !p.parentKey)
const hasChildren = (x: DraftTask) => draft.tasks.some(c => c.parentKey === x.key)
const label = (s: string) => s.trim() || t('projectTemplates.untitled')

// ---- save
const saving = ref(false)
async function save() {
  if (!tpl.value || saving.value) return
  const roleName = (u: string) => draft.roles.find(r => String(r.uid) === u)?.name.trim() || null
  // A renamed role keeps its rules: `role:<old>` becomes `role:<new>`.
  const renames = draft.roles.filter(r => r.was && r.was !== r.name.trim()).map(r => [`"role:${r.was}"`, JSON.stringify(`role:${r.name.trim()}`)] as const)
  const automations = draft.automations.map((a) => {
    let rule = JSON.stringify(a.rule)
    for (const [from, to] of renames) rule = rule.split(from).join(to)
    return { name: a.name, rule: JSON.parse(rule) }
  })
  const hourBank = draft.contractType === 'hour_bank' && draft.bankHours.trim() !== ''
    ? { includedMinutes: toMinutes(draft.bankHours)!, ...(finance.value ? { monthlyFee: amount(draft.bankFee) } : {}) }
    : null
  saving.value = true
  try {
    await $fetch(`/api/v1/project-templates/${id}` as string, {
      method: 'PUT',
      body: {
        version: baseVersion.value, name: draft.name, description: draft.description.trim() || null, currency: draft.currency.trim().toUpperCase() || null,
        contractType: draft.contractType, billingIncrementMinutes: draft.increment, budgetMinutes: toMinutes(draft.budgetHours), hourBank,
        ...(finance.value ? { agreedAmount: draft.contractType === 'fixed_price' ? amount(draft.agreedAmount) : null, hourlyAmount: draft.contractType === 'fixed_price' ? null : amount(draft.hourlyAmount) } : {}),
        roles: draft.roles.map(r => r.name.trim()).filter(Boolean),
        milestones: draft.milestones.map(m => ({ key: m.key, title: m.title, offsetDays: toInt(m.offset) })),
        tasks: draft.tasks.map(x => ({
          key: x.key, parentKey: x.parentKey || null, milestoneKey: x.milestoneKey || null, title: x.title, description: x.description.trim() || null,
          priority: x.priority, estimateMinutes: toMinutes(x.estimate), dueOffsetDays: toInt(x.offset), role: roleName(x.roleUid),
        })),
        automations,
      },
    })
    toasts.success(t('common.saved'))
    await refresh()
    if (tpl.value) reset(tpl.value) // saved: the draft is the server's again
  }
  catch (e) {
    toasts.error(e)
    // Any failure keeps what was typed. A conflict also loads the server's version, shown next to the draft.
    if (errorCode(e) === 'stale') { await refresh(); conflict.value = true }
  }
  finally { saving.value = false }
}

// ---- share, archive
async function act(path: string, body?: Record<string, unknown>) {
  try {
    await $fetch(`/api/v1/project-templates/${id}/${path}` as string, { method: 'POST', body })
    await refresh()
    // Sharing and archiving do not touch what the draft edits: unsaved edits now build on the new version.
    if (dirty.value && tpl.value) baseVersion.value = tpl.value.version
    return true
  }
  catch (e) { toasts.error(e); return false }
}
async function share() { if (await act('share')) toasts.success(t('projectTemplates.shareDone')) }
async function unshare() {
  if (await confirm({ title: t('projectTemplates.unshareTitle'), text: t('projectTemplates.unshareText'), confirmLabel: t('projectTemplates.unshare') })) await act('unshare')
}
async function archive(archived: boolean) {
  if (archived && !await confirm({ title: t('projectTemplates.archiveTitle'), text: t('projectTemplates.archiveText'), confirmLabel: t('projectTemplates.archive'), danger: true })) return
  if (await act('archive', { archived })) toasts.success(t('common.saved'))
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <LoadError v-if="error" @retry="refresh()" />
    <template v-else-if="tpl">
      <PageHeader :title="tpl.name" :back="{ to: '/projects?tab=templates', label: t('projectTemplates.title') }">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span class="badge badge-sm" :class="tpl.shared ? 'badge-outline' : 'badge-ghost'"><AppIcon v-if="!tpl.shared" name="lock" :size="12" />{{ tpl.shared ? t('projectTemplates.shared') : t('projectTemplates.private') }}</span>
          <span v-if="tpl.archived" class="badge badge-sm badge-ghost">{{ t('projectTemplates.archived') }}</span>
          <span v-if="!tpl.mine">{{ t('projectTemplates.by', { name: tpl.createdByName }) }}</span>
        </div>
        <template #actions>
          <NuxtLink v-if="!tpl.archived" :to="`/projects?template=${tpl.id}`" class="btn btn-primary btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.useIt') }}</NuxtLink>
          <template v-if="tpl.canManage">
            <button v-if="!tpl.archived && !tpl.shared" type="button" class="btn btn-sm" @click="share">{{ t('projectTemplates.share') }}</button>
            <button v-if="!tpl.archived && tpl.shared" type="button" class="btn btn-ghost btn-sm" @click="unshare">{{ t('projectTemplates.unshare') }}</button>
            <button v-if="tpl.archived" type="button" class="btn btn-sm" @click="archive(false)">{{ t('projectTemplates.unarchive') }}</button>
            <button v-else type="button" class="btn btn-ghost btn-sm" @click="archive(true)">{{ t('projectTemplates.archive') }}</button>
          </template>
        </template>
      </PageHeader>
      <p v-if="tpl.archived" class="text-sm rounded-field border border-base-300 bg-[var(--tone-sand)] px-3 py-2" role="status">{{ t('projectTemplates.archivedNote') }}</p>
      <p v-else-if="!tpl.canManage" class="text-sm muted">{{ t('projectTemplates.readOnly') }}</p>
      <p v-else-if="!tpl.shared" class="text-sm muted">{{ t('projectTemplates.privateNote') }}</p>

      <div v-if="conflict" role="alert" class="alert alert-warning flex flex-col items-start gap-2 text-sm">
        <p class="font-medium">{{ t('projectView.conflict') }}</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-sm" @click="tpl && reset(tpl)">{{ t('projectView.loadServer') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="tpl && (baseVersion = tpl.version, conflict = false)">{{ t('projectView.keepMine') }}</button>
        </div>
      </div>
      <form class="flex flex-col gap-4 sm:gap-6" v-submit="save">
        <fieldset :disabled="!editable" class="contents">
          <section class="card bg-base-100" aria-labelledby="tpl-general">
            <div class="card-body gap-4">
              <h2 id="tpl-general" class="card-title">{{ t('projectTemplates.general') }}</h2>
              <label class="form-control max-w-xl"><span class="label">{{ t('common.name') }}</span><input v-model="draft.name" required maxlength="200" class="input input-sm w-full"></label>
              <label class="form-control"><span class="label">{{ t('common.description') }} <span class="font-normal muted">(Markdown)</span></span><textarea v-model="draft.description" rows="4" maxlength="20000" class="textarea textarea-sm w-full" /></label>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-contract">
            <div class="card-body gap-4">
              <h2 id="tpl-contract" class="card-title">{{ t('projectTemplates.contract') }}</h2>
              <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label class="form-control"><span class="label">{{ t('hourly.contractType') }}</span>
                  <select v-model="draft.contractType" class="select select-sm w-full">
                    <option v-for="c in ['fixed_price', 'hourly', 'hour_bank'] as const" :key="c" :value="c">{{ t(`hourly.${c}`) }}</option>
                  </select>
                </label>
                <label v-if="draft.contractType !== 'fixed_price'" class="form-control"><span class="label">{{ t('hourly.rounding') }}</span>
                  <select v-model.number="draft.increment" class="select select-sm w-full">
                    <option v-for="m in [1, 6, 15, 30]" :key="m" :value="m">{{ t('hourly.roundTo', { n: m }, m) }}</option>
                  </select>
                </label>
                <label class="form-control"><span class="label">{{ t('projectTemplates.currency') }}</span>
                  <input v-model="draft.currency" maxlength="3" pattern="[A-Za-z]{3}" class="input input-sm w-full uppercase" aria-describedby="tpl-currency-help">
                  <span id="tpl-currency-help" class="text-meta muted mt-1">{{ t('projectTemplates.currencyHelp') }}</span>
                </label>
                <label class="form-control"><span class="label">{{ t('projectTemplates.budgetHours') }}</span><input v-model="draft.budgetHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
                <template v-if="draft.contractType === 'hour_bank'">
                  <label class="form-control"><span class="label">{{ t('projectTemplates.includedHours') }}</span><input v-model="draft.bankHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
                </template>
                <template v-if="finance">
                  <label v-if="draft.contractType === 'fixed_price'" class="form-control"><span class="label">{{ t('projectTemplates.agreedAmount') }}</span><input v-model="draft.agreedAmount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
                  <label v-else class="form-control"><span class="label">{{ t('projectTemplates.hourlyAmount') }}</span><input v-model="draft.hourlyAmount" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
                  <label v-if="draft.contractType === 'hour_bank'" class="form-control"><span class="label">{{ t('projectTemplates.monthlyFee') }}</span><input v-model="draft.bankFee" inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full"></label>
                </template>
              </div>
              <p v-if="!finance" class="text-sm muted">{{ t('projectTemplates.noFinance') }}</p>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-roles">
            <div class="card-body gap-3">
              <h2 id="tpl-roles" class="card-title">{{ t('projectTemplates.roles') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.rolesHelp') }}</p>
              <ul class="flex flex-col gap-2" data-list="roles">
                <li v-for="(r, i) in draft.roles" :key="r.uid" class="flex gap-2 items-center max-w-md">
                  <input v-model="r.name" required maxlength="60" class="input input-sm w-full" :aria-label="t('projectTemplates.roleName', { n: i + 1 })">
                  <button v-if="editable" type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: label(r.name) })" @click="removeRole(i)"><AppIcon name="trash" :size="16" /></button>
                </li>
              </ul>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addRole"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.addRole') }}</button></div>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-milestones">
            <div class="card-body gap-3">
              <h2 id="tpl-milestones" class="card-title">{{ t('projectTemplates.milestones') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.offsetHelp') }}</p>
              <ol class="flex flex-col gap-2" data-list="milestones">
                <li v-for="(m, i) in draft.milestones" :key="m.key" class="flex flex-wrap gap-2 items-end">
                  <label class="form-control flex-1 basis-56"><span class="label">{{ t('projectTemplates.titleField') }}</span><input v-model="m.title" required maxlength="300" class="input input-sm w-full"></label>
                  <label class="form-control w-24"><span class="label">{{ t('projectTemplates.offsetDays') }}</span><input v-model="m.offset" type="number" min="-3650" max="3650" step="1" class="input input-sm w-full"></label>
                  <div v-if="editable" class="flex gap-1">
                    <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === 0" :aria-label="t('projectTemplates.moveUp', { name: label(m.title) })" @click="move(draft.milestones, i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
                    <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === draft.milestones.length - 1" :aria-label="t('projectTemplates.moveDown', { name: label(m.title) })" @click="move(draft.milestones, i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
                    <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: label(m.title) })" @click="removeMilestone(i)"><AppIcon name="trash" :size="16" /></button>
                  </div>
                </li>
              </ol>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addMilestone"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.addMilestone') }}</button></div>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-tasks">
            <div class="card-body gap-3">
              <h2 id="tpl-tasks" class="card-title">{{ t('projectTemplates.tasks') }}</h2>
              <ol class="flex flex-col" data-list="tasks">
                <li v-for="(x, i) in draft.tasks" :key="x.key" class="flex flex-col gap-2 py-3 border-t border-[var(--line)] first:border-t-0" :class="{ 'sm:pl-8': x.parentKey }">
                  <div class="flex flex-wrap gap-2 items-end">
                    <label class="form-control flex-1 basis-56"><span class="label">{{ t('projectTemplates.titleField') }}</span><input v-model="x.title" required maxlength="300" class="input input-sm w-full"></label>
                    <label class="form-control w-24"><span class="label">{{ t('projectTemplates.offsetDays') }}</span><input v-model="x.offset" type="number" min="-3650" max="3650" step="1" class="input input-sm w-full"></label>
                    <label class="form-control w-40"><span class="label">{{ t('projectTemplates.role') }}</span>
                      <select v-model="x.roleUid" class="select select-sm w-full">
                        <option value="">{{ t('projectTemplates.noRole') }}</option>
                        <option v-for="r in draft.roles.filter(r => r.name.trim())" :key="r.uid" :value="String(r.uid)">{{ r.name }}</option>
                      </select>
                    </label>
                    <div v-if="editable" class="flex gap-1">
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === 0" :aria-label="t('projectTemplates.moveUp', { name: label(x.title) })" @click="move(draft.tasks, i, -1)"><AppIcon name="left" :size="16" class="rotate-90" /></button>
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="i === draft.tasks.length - 1" :aria-label="t('projectTemplates.moveDown', { name: label(x.title) })" @click="move(draft.tasks, i, 1)"><AppIcon name="right" :size="16" class="rotate-90" /></button>
                      <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: label(x.title) })" @click="removeTask(i)"><AppIcon name="trash" :size="16" /></button>
                    </div>
                  </div>
                  <details class="text-sm">
                    <summary class="cursor-pointer w-fit muted py-1">{{ t('projectTemplates.more') }}</summary>
                    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
                      <label class="form-control"><span class="label">{{ t('tasks.parent') }}</span>
                        <select v-model="x.parentKey" class="select select-sm w-full" :disabled="hasChildren(x)">
                          <option value="">{{ t('projectTemplates.noParent') }}</option>
                          <option v-for="p in parents(x)" :key="p.key" :value="p.key">{{ label(p.title) }}</option>
                        </select>
                      </label>
                      <label class="form-control"><span class="label">{{ t('tasks.milestone') }}</span>
                        <select v-model="x.milestoneKey" class="select select-sm w-full">
                          <option value="">{{ t('projectTemplates.noMilestone') }}</option>
                          <option v-for="m in draft.milestones" :key="m.key" :value="m.key">{{ label(m.title) }}</option>
                        </select>
                      </label>
                      <label class="form-control"><span class="label">{{ t('tasks.priority') }}</span>
                        <select v-model="x.priority" class="select select-sm w-full">
                          <option v-for="p in PRIORITIES" :key="p" :value="p">{{ t(`tasks.priorities.${p}`) }}</option>
                        </select>
                      </label>
                      <label class="form-control"><span class="label">{{ t('projectTemplates.estimateHours') }}</span><input v-model="x.estimate" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
                      <label class="form-control sm:col-span-full"><span class="label">{{ t('common.description') }} <span class="font-normal muted">(Markdown)</span></span><textarea v-model="x.description" rows="3" maxlength="20000" class="textarea textarea-sm w-full" /></label>
                    </div>
                  </details>
                </li>
              </ol>
              <div v-if="editable"><button type="button" class="btn btn-sm gap-2" @click="addTask"><AppIcon name="plus" :size="16" />{{ t('projectTemplates.addTask') }}</button></div>
            </div>
          </section>

          <section class="card bg-base-100" aria-labelledby="tpl-automations">
            <div class="card-body gap-3">
              <h2 id="tpl-automations" class="card-title">{{ t('projectTemplates.automations') }}</h2>
              <p class="text-sm muted">{{ t('projectTemplates.automationsHelp') }}</p>
              <p v-if="!draft.automations.length" class="text-sm muted">{{ t('projectTemplates.noAutomations') }}</p>
              <ul v-else class="flex flex-col gap-1">
                <li v-for="(a, i) in draft.automations" :key="a.id" class="flex items-center gap-2 text-sm">
                  <span class="mr-auto">{{ a.name }}</span>
                  <button v-if="editable" type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('projectTemplates.removeItem', { name: a.name })" @click="draft.automations.splice(i, 1)"><AppIcon name="trash" :size="16" /></button>
                </li>
              </ul>
            </div>
          </section>
        </fieldset>

        <div v-if="editable" class="flex flex-wrap items-center gap-3 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 bg-base-200/95 py-3 z-10">
          <button class="btn btn-primary btn-sm" :disabled="saving || !dirty">{{ t('common.save') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="!dirty" @click="cancelEdits">{{ t('common.cancel') }}</button>
          <span v-if="dirty" class="text-sm muted" role="status">{{ t('projectTemplates.dirty') }}</span>
        </div>
      </form>
    </template>
  </div>
</template>
