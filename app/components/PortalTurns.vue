<script setup lang="ts">
// Whose turn it is on the team's portal tab (client-portal OR-3): what the client has sent and nobody has looked at,
// and what is still waiting for them, to remind, move or take back. The slot sits between the two.
import { ASK_ICONS, type TeamAsk } from '~/utils/portal-asks'
import { listNames, type ProjectPortalView, type TeamDeliverable } from '~/utils/portal-team'
import { toZoned } from '#shared/utils/tz'

const props = defineProps<{ asks: TeamAsk[], files: TeamDeliverable[], portal: ProjectPortalView, canPublish: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { day, when } = useFormat()
const tz = useTz()
const toasts = useToasts()
const { confirm } = useConfirm()

const answered = computed(() => props.asks.filter(a => a.state === 'answered'))
const reviewed = computed(() => props.asks.filter(a => a.state === 'reviewed'))
const lookingId = ref<string>()
const looking = computed(() => props.asks.find(a => a.id === lookingId.value && a.answer))

interface Waiting { id: string, title: string, note: string | null, due: string | null, lastRemindedAt: string | null, remind: string, save: (due: string | null) => Promise<unknown>, ask?: TeamAsk }
const waiting = computed<Waiting[]>(() => [
  ...props.files.filter(d => !d.archivedAt).flatMap((d) => {
    const v = d.versions.find(x => x.status === 'published')
    if (!v?.approvalRequested || (v.decision && v.decision.state !== 'pending')) return []
    return [{
      id: v.id, title: t('portalTeam.waiting.approve', { title: d.title }), note: t('portalTeam.waiting.version', { n: v.number }), due: v.dueDate, lastRemindedAt: v.lastRemindedAt,
      remind: `/api/v1/deliverable-versions/${v.id}/remind`,
      save: (dueDate: string | null) => $fetch<unknown>(`/api/v1/deliverable-versions/${v.id}` as string, { method: 'PATCH', body: { revision: v.revision, dueDate } }),
    }]
  }),
  ...props.asks.filter(a => a.state === 'waiting').map(a => ({
    id: a.id, title: a.title, note: null, due: a.dueDate, lastRemindedAt: a.lastRemindedAt, ask: a,
    remind: `/api/v1/asks/${a.id}/remind`,
    save: (dueDate: string | null) => $fetch<unknown>(`/api/v1/asks/${a.id}` as string, { method: 'PATCH', body: { version: a.version, dueDate } }),
  })),
])

const readers = computed(() => props.portal.readers.map(r => r.name))
const blocked = computed(() => (props.portal.state !== 'open' ? t('portalTeam.waiting.paused') : !readers.value.length ? t('portalTeam.waiting.nobody') : null))
const remindedToday = (w: Waiting) => !!w.lastRemindedAt && toZoned(w.lastRemindedAt, tz.value).date === todayInTz(tz.value)

const busy = ref<string>()
async function remind(w: Waiting) {
  busy.value = w.id
  try {
    const sent = await $fetch<{ readers: string[] }>(w.remind as string, { method: 'POST' })
    toasts.success(t('portalTeam.waiting.reminded', { names: listNames(sent.readers) }))
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = undefined }
  emit('changed')
}

const dating = ref<string>()
const date = ref('')
function changeDate(w: Waiting) {
  dating.value = w.id
  date.value = w.due ?? ''
}
async function saveDate(w: Waiting) {
  try {
    await w.save(date.value || null)
    toasts.success(t('common.saved'))
    dating.value = undefined
  }
  catch (e) { toasts.error(e) }
  emit('changed')
}

async function withdraw(ask: TeamAsk) {
  if (!await confirm({ title: t('portalTeam.withdrawTitle', { title: ask.title }), text: `${t('portalTeam.withdrawText.ask')} ${t('portalTeam.noMailSent')}`, confirmLabel: t('portalTeam.withdraw'), danger: true })) return
  try { await $fetch<unknown>(`/api/v1/asks/${ask.id}/withdraw` as string, { method: 'POST' }) }
  catch (e) { toasts.error(e) }
  emit('changed')
}
function reviewedNow() {
  lookingId.value = undefined
  toasts.success(t('common.saved'))
  emit('changed')
}
</script>

<template>
  <div class="flex flex-col gap-3 sm:gap-4 min-w-0">
    <section v-if="answered.length || reviewed.length" class="card bg-base-100" aria-labelledby="portal-ours">
      <div class="card-body gap-1">
        <h2 id="portal-ours" class="card-title">{{ t('portalTeam.ours') }}<span v-if="answered.length" class="muted font-normal">· {{ t('portalAsks.things', { n: answered.length }, answered.length) }}</span></h2>
        <ul v-if="answered.length" class="rows">
          <li v-for="a in answered" :key="a.id" class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <AppIcon :name="ASK_ICONS[a.kind]" :size="16" />
            <div class="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
              <p class="text-sm font-semibold">{{ a.title }}</p>
              <p class="text-meta muted">{{ a.answer!.sentByName }} · {{ when(a.answer!.sentAt) }}</p>
            </div>
            <button type="button" class="btn btn-sm pointer-coarse:h-11 ml-auto" @click="lookingId = a.id">{{ t('portalTeam.peek') }}<span class="sr-only">: {{ a.title }}</span></button>
          </li>
        </ul>
        <p v-else class="text-sm muted">{{ t('portalTeam.nothingOurs') }}</p>
        <details v-if="reviewed.length">
          <summary class="text-sm font-semibold muted cursor-pointer min-h-11 flex items-center">{{ t('portalTeam.alreadyDone', { n: reviewed.length }) }}</summary>
          <ul class="rows">
            <li v-for="a in reviewed" :key="a.id">
              <button type="button" class="link text-sm text-left min-h-11 [overflow-wrap:anywhere]" @click="lookingId = a.id">{{ a.title }}</button>
            </li>
          </ul>
        </details>
      </div>
    </section>

    <slot />

    <section v-if="waiting.length" class="card bg-base-100" aria-labelledby="portal-waiting">
      <div class="card-body gap-1">
        <h2 id="portal-waiting" class="card-title">{{ t('portalTeam.waiting.title') }}<span class="muted font-normal">· {{ t('portalAsks.things', { n: waiting.length }, waiting.length) }}</span></h2>
        <ul class="rows">
          <li v-for="w in waiting" :key="w.id" class="flex flex-col gap-1.5">
            <div class="[overflow-wrap:anywhere]">
              <p class="text-sm font-semibold">{{ w.title }}</p>
              <p class="text-meta muted">{{ w.due ? t('portalAsks.by', { date: day(w.due) }) : t('portalTeam.versionForm.noDue') }}<template v-if="w.note"> · {{ w.note }}</template></p>
            </div>
            <form v-if="dating === w.id" v-submit="() => saveDate(w)" class="flex flex-wrap items-end gap-2">
              <label class="form-control"><span class="label">{{ t('portalTeam.newDate') }}</span><input v-model="date" type="date" class="input input-sm pointer-coarse:h-11" autofocus></label>
              <button class="btn btn-sm btn-primary pointer-coarse:h-11">{{ t('portalTeam.saveDate') }}</button>
              <button type="button" class="btn btn-sm btn-ghost pointer-coarse:h-11" @click="dating = undefined">{{ t('common.cancel') }}</button>
            </form>
            <div v-else-if="canPublish" class="flex flex-wrap items-center gap-1">
              <p v-if="remindedToday(w)" class="text-meta font-semibold flex items-center gap-1 mr-1" role="status"><AppIcon name="check" :size="14" />{{ t('portalTeam.waiting.remindedToday') }}</p>
              <p v-else-if="blocked" class="text-meta muted mr-1">{{ blocked }}</p>
              <button v-else type="button" class="btn btn-xs pointer-coarse:h-11" :disabled="busy === w.id" @click="remind(w)">{{ t('portalTeam.waiting.remind') }}<span class="sr-only">: {{ w.title }}</span></button>
              <button type="button" class="btn btn-ghost btn-xs pointer-coarse:h-11" @click="changeDate(w)">{{ t('portalTeam.changeDate') }}<span class="sr-only">: {{ w.title }}</span></button>
              <button v-if="w.ask" type="button" class="btn btn-ghost btn-xs pointer-coarse:h-11" @click="withdraw(w.ask)">{{ t('portalTeam.withdraw') }}<span class="sr-only">: {{ w.title }}</span></button>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <PortalResponseDialog v-if="looking" :ask="looking" @close="lookingId = undefined" @reviewed="reviewedNow" />
  </div>
</template>
