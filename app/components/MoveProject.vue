<script setup lang="ts">
// «Move to another area…» (project-area 04): pick the destination and read, before confirming, the server's preview —
// who will no longer see the project and what of theirs is cleaned up, who will see it again, and what stops the move.
// The move asks the server again; if anything changed meanwhile, the preview is redone with the new answer.
interface Area { id: string, name: string, kind: 'business' | 'personal', visibility: 'members' | 'all_internal', archivedAt: string | null, isMember: boolean }
interface Preview {
  to: { id: string, name: string, kind: 'business' | 'personal' }
  losing: { userId: string, name: string, openTasks: number, futureBlocks: number, rules: number, timerRunning: boolean }[]
  gaining: { everyone: boolean, people: { userId: string, name: string }[] }
  removedMembers: number
  removedGoalLinks: number
  blockers: { code: 'timer_running' | 'portal_open' | 'others_time' | 'has_expenses', name?: string, taskTitle?: string | null }[]
}
// `bare`: a row of a shared surface (project → Configuració) instead of a card of its own.
const props = defineProps<{ projectId: string, version: number, area: { id: string, name: string, kind: 'business' | 'personal' }, bare?: boolean }>()
const emit = defineEmits<{ moved: [], changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const dialog = ref<HTMLDialogElement>()
const opener = ref<HTMLButtonElement>()
const isOpen = ref(false)
const target = ref('')
const preview = ref<Preview | null>(null)
const failed = ref(false)
const loading = ref(false)
const busy = ref(false)
let key = ''
let seq = 0

const { data: areas } = useRead<Area[]>('/api/v1/areas', { lazy: true, default: () => [] })
/** Where it may go (the server checks again): an open business area you belong to (or open to all), or your own personal one. */
const choices = computed(() => areas.value.filter(a => a.id !== props.area.id && !a.archivedAt && (a.kind === 'personal' || a.isMember || a.visibility === 'all_internal')))
const areaName = (a: { name: string, kind: string }) => (a.kind === 'personal' ? t('settings.personal') : a.name)

async function open() {
  isOpen.value = true
  target.value = ''
  preview.value = null
  failed.value = false
  key = newKey()
  await nextTick()
  dialog.value?.showModal()
}

async function load() {
  const mine = ++seq
  preview.value = null
  failed.value = false
  if (!target.value) return
  loading.value = true
  try {
    const p = await $fetch<Preview>(`/api/v1/projects/${props.projectId}/move` as string, { method: 'POST', body: { areaId: target.value, version: props.version, preview: true } })
    if (mine === seq) preview.value = p
  }
  catch (e) {
    if (mine === seq) { failed.value = true; toasts.error(e) }
  }
  finally { if (mine === seq) loading.value = false }
}
watch(target, load)
// A new version (the parent reloaded after a conflict): the preview is asked again.
watch(() => props.version, () => { if (isOpen.value && target.value) void load() })

const parts = (l: Preview['losing'][number]) => [
  l.openTasks ? t('moveProject.unassigned', { n: l.openTasks }, l.openTasks) : '',
  l.futureBlocks ? t('moveProject.blocks', { n: l.futureBlocks }, l.futureBlocks) : '',
  l.rules ? t('moveProject.rules', { n: l.rules }, l.rules) : '',
].filter(Boolean).join(' · ') || t('moveProject.nothingOfTheirs')
const blocker = (b: Preview['blockers'][number]) => t(`moveProject.blocked.${b.code}`, { name: b.name ?? '', task: b.taskTitle ?? t('common.hidden') })

async function move() {
  if (!preview.value || preview.value.blockers.length || busy.value) return
  busy.value = true
  const to = preview.value.to
  try {
    await $fetch(`/api/v1/projects/${props.projectId}/move` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { areaId: target.value, version: props.version } })
    toasts.success(t('moveProject.done', { area: areaName(to) }))
    isOpen.value = false // before the parent reloads: the new version must not ask for a preview again
    target.value = ''
    dialog.value?.close()
    emit('moved')
  }
  catch (e) {
    toasts.error(e)
    key = newKey()
    // Something changed since the preview (a timer started, someone edited the project): read it all again.
    if (errorCode(e) === 'stale') emit('changed')
    else await load()
  }
  finally { busy.value = false }
}
</script>

<template>
  <section :class="bare ? 'py-4 first:pt-0 last:pb-0 border-t border-[var(--line)] first:border-t-0' : 'card bg-base-100'" aria-labelledby="move-heading">
    <div :class="bare ? 'flex flex-wrap items-start gap-x-4 gap-y-2' : 'card-body'">
      <div class="flex-1 basis-56 min-w-0 flex flex-col gap-1">
        <component :is="bare ? 'h3' : 'h2'" id="move-heading" :class="bare ? 'font-semibold' : 'card-title'">{{ t('moveProject.area') }}</component>
        <p class="text-sm">{{ areaName(area) }}</p>
      </div>
      <div><button ref="opener" type="button" class="btn btn-sm" @click="open">{{ t('moveProject.open') }}</button></div>
    </div>
  </section>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="move-title" @close="isOpen = false; opener?.focus()">
      <form v-if="isOpen" class="modal-box flex flex-col gap-4 max-w-lg" @submit.prevent="move">
        <div>
          <h2 id="move-title" class="section-title">{{ t('moveProject.title') }}</h2>
          <p class="text-sm muted mt-1">{{ t('moveProject.from', { area: areaName(area) }) }}</p>
        </div>
        <label class="form-control"><span class="label">{{ t('moveProject.to') }}</span>
          <select v-model="target" class="select select-sm w-full" required autofocus>
            <option value="" disabled>—</option>
            <option v-for="a in choices" :key="a.id" :value="a.id">{{ areaName(a) }}</option>
          </select>
        </label>
        <p v-if="!choices.length" class="text-sm muted">{{ t('moveProject.noChoices') }}</p>

        <div aria-live="polite" class="flex flex-col gap-3 text-sm">
          <p v-if="loading" class="muted">{{ t('moveProject.checking') }}</p>
          <LoadError v-else-if="failed" compact @retry="load" />
          <template v-else-if="preview">
            <div v-if="preview.blockers.length" class="rounded-box border-2 border-[var(--late)] p-3 flex flex-col gap-1" role="alert">
              <p class="font-bold">{{ t('moveProject.cannot') }}</p>
              <ul class="list-disc pl-5"><li v-for="(b, i) in preview.blockers" :key="i">{{ blocker(b) }}</li></ul>
            </div>
            <div>
              <p class="font-semibold">{{ preview.losing.length ? t('moveProject.losing') : t('moveProject.nobodyLoses') }}</p>
              <ul v-if="preview.losing.length" class="list-disc pl-5 mt-1"><li v-for="l in preview.losing" :key="l.userId"><span class="font-medium">{{ l.name }}</span>: {{ parts(l) }}</li></ul>
            </div>
            <p v-if="preview.to.kind === 'personal'">{{ t('moveProject.onlyYou') }}</p>
            <p v-else-if="preview.gaining.everyone">{{ t('moveProject.everyone') }}</p>
            <p v-else-if="preview.gaining.people.length">{{ t('moveProject.gaining', { names: preview.gaining.people.map(p => p.name).join(', ') }) }}</p>
            <p v-if="preview.removedMembers">{{ t('moveProject.members', { n: preview.removedMembers }, preview.removedMembers) }}</p>
            <p v-if="preview.removedGoalLinks">{{ t('moveProject.goals', { n: preview.removedGoalLinks }, preview.removedGoalLinks) }}</p>
            <p class="muted">{{ t('moveProject.hoursStay') }}</p>
          </template>
        </div>

        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="!preview || !!preview.blockers.length || busy || loading">{{ t('moveProject.confirm') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>
