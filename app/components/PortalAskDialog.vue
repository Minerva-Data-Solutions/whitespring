<script setup lang="ts">
// «Demana una cosa al client» (client-portal OR-3): what is needed, by when, and how the client will see it. It is
// saved as a draft and goes out with the next publication.
import { ASK_ICONS, ASK_KINDS, takesFiles, type AskKind, type TeamAsk } from '~/utils/portal-asks'
import { listNames } from '~/utils/portal-team'
import { addDays } from '#shared/utils/tz'

const props = defineProps<{ projectId: string, ask?: TeamAsk, readers: string[] }>()
const emit = defineEmits<{ close: [], saved: [id: string] }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()

const start = { kind: (props.ask?.kind ?? 'photos') as AskKind, title: props.ask?.title ?? '', detail: props.ask?.detail ?? '', due: props.ask?.dueDate ?? '' }
const form = reactive({ ...start })
const dirty = computed(() => (Object.keys(start) as (keyof typeof start)[]).some(k => form[k] !== start[k]))
useUnsavedForm(() => dirty.value)
const discard = useDiscard()
async function close() { if (await discard(dirty.value)) emit('close') }

const quickDates = [1, 2, 3].map(weeks => ({ weeks, date: addDays(todayInTz(tz.value), weeks * 7) }))
const action = computed(() => t(form.kind === 'photos' ? 'portalAsks.pickPhotos' : takesFiles(form.kind) ? 'portalAsks.pickFiles' : form.kind === 'text' ? 'portalAsks.write' : 'portalAsks.reply'))

const saving = ref(false)
const key = newKey()
async function save() {
  saving.value = true
  const fields = { kind: form.kind, title: form.title.trim(), detail: form.detail.trim() || null, dueDate: form.due || null }
  try {
    const saved = props.ask
      ? await $fetch<{ id: string }>(`/api/v1/asks/${props.ask.id}` as string, { method: 'PATCH', body: { ...fields, version: props.ask.version } })
      : await $fetch<{ id: string }>(`/api/v1/projects/${props.projectId}/asks` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: fields })
    emit('saved', saved.id)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <PortalDialog :title="t(ask ? 'portalTeam.askForm.editTitle' : 'portalTeam.askForm.title')" :lead="t('portalTeam.versionForm.lead')" wide @close="close">
    <form v-submit="save" class="grid gap-4 items-start md:grid-cols-2">
      <div class="flex flex-col gap-3 min-w-0">
        <fieldset class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <legend class="sr-only">{{ t('portalTeam.askForm.what') }}</legend>
          <label v-for="kind in ASK_KINDS" :key="kind" class="btn h-auto py-3 flex-col gap-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2" :class="{ 'pick-on': form.kind === kind }">
            <input v-model="form.kind" type="radio" name="ask-kind" :value="kind" class="sr-only">
            <!-- The chosen one also carries a tick: the tint alone is faint on a dark theme. -->
            <AppIcon :name="form.kind === kind ? 'check' : ASK_ICONS[kind]" :size="18" />
            <span class="text-meta">{{ t(`portalTeam.askForm.kinds.${kind}`) }}</span>
          </label>
        </fieldset>
        <label class="form-control">
          <span class="label">{{ t('portalTeam.askForm.need') }}</span>
          <input v-model="form.title" required maxlength="200" class="input w-full" :placeholder="t('portalTeam.askForm.needPlaceholder')" autofocus>
        </label>
        <label class="form-control">
          <span class="label">{{ t('portalTeam.askForm.detail') }}</span>
          <textarea v-model="form.detail" rows="2" maxlength="2000" class="textarea w-full" />
        </label>
        <div class="flex flex-col gap-2">
          <label class="form-control"><span class="label">{{ t('portalTeam.versionForm.due') }}</span><input v-model="form.due" type="date" class="input w-full sm:w-56"></label>
          <div class="flex flex-wrap gap-2">
            <button v-for="q in quickDates" :key="q.weeks" type="button" class="btn btn-xs pointer-coarse:h-11" :class="{ 'pick-on': form.due === q.date }" :aria-pressed="form.due === q.date" @click="form.due = q.date">{{ t('portalTeam.versionForm.weeks', { n: q.weeks }, q.weeks) }}</button>
            <button type="button" class="btn btn-xs pointer-coarse:h-11" :class="{ 'pick-on': !form.due }" :aria-pressed="!form.due" @click="form.due = ''">{{ t('portalTeam.versionForm.noDue') }}</button>
          </div>
        </div>
      </div>
      <section class="flex flex-col gap-2 min-w-0" :aria-label="t('portalTeam.askForm.preview')">
        <p class="font-semibold text-sm">{{ t('portalTeam.askForm.preview') }}</p>
        <div class="rounded-box border-2 border-(--edge) bg-(--tone-sand)/40 p-4 flex flex-col gap-3">
          <p class="font-bold">{{ t('portalAsks.yourTurn') }}</p>
          <PortalAskRow :kind="form.kind" :title="form.title.trim() || t('portalTeam.askForm.needPlaceholder')" :detail="form.detail.trim() || null" :due-date="form.due || null">
            <span class="btn btn-sm pointer-events-none" aria-hidden="true">{{ action }}</span>
          </PortalAskRow>
        </div>
        <p v-if="readers.length" class="text-meta muted [overflow-wrap:anywhere]">{{ t('portalTeam.willSee', { names: listNames(readers) }, readers.length) }}</p>
        <p v-else class="text-meta muted">{{ t('portalTeam.nobody') }}</p>
      </section>
      <div class="flex justify-end gap-2 md:col-span-2">
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="close">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="saving || !dirty || !form.title.trim()">{{ t('portalTeam.saveDraft') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>
