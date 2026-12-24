<script setup lang="ts">
// Something the client has to answer: remind them, move the date, take it back, or go on from it. Publishers only for
// what reaches the client.
import { listNames, withdrawalText, type ProjectPortalView, type TeamDeliverable, type WaitingTurn } from '~/utils/portal-team'
import { toZoned } from '#shared/utils/tz'

const props = defineProps<{ item: WaitingTurn, portal: ProjectPortalView, files: TeamDeliverable[], canPublish: boolean }>()
const emit = defineEmits<{ close: [], changed: [], next: [deliverableId: string], file: [deliverableId: string] }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()
const { confirm } = useConfirm()

const approval = props.item.kind === 'approval'
const version = computed(() => props.files.find(d => d.id === props.item.deliverableId)?.versions.find(v => v.id === props.item.id))
const title = computed(() => (approval ? t('portalTeam.waiting.approve', { title: props.item.title }) : props.item.title))

const date = ref(props.item.dueDate ?? '')
const busy = ref(false)
async function act(fn: () => Promise<unknown>, said: string) {
  busy.value = true
  try { await fn(); toasts.success(said) }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
  emit('changed')
}
const saveDate = () => act(() => (approval
  ? $fetch<unknown>(`/api/v1/deliverable-versions/${props.item.id}` as string, { method: 'PATCH', body: { revision: props.item.revision, dueDate: date.value || null } })
  : $fetch<unknown>(`/api/v1/asks/${props.item.id}` as string, { method: 'PATCH', body: { version: props.item.revision, dueDate: date.value || null } })), t('common.saved'))

const readers = computed(() => props.portal.readers.map(r => r.name))
const blocked = computed(() => (props.portal.state !== 'open' ? t('portalTeam.waiting.paused') : !readers.value.length ? t('portalTeam.waiting.nobody') : null))
const remindedToday = computed(() => !!props.item.lastRemindedAt && toZoned(props.item.lastRemindedAt, tz.value).date === todayInTz(tz.value))
async function remind() {
  busy.value = true
  try {
    const sent = await $fetch<{ readers: string[] }>(`/api/v1/${approval ? 'deliverable-versions' : 'asks'}/${props.item.id}/remind` as string, { method: 'POST' })
    toasts.success(t('portalTeam.waiting.reminded', { names: listNames(sent.readers) }))
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
  emit('changed')
}

async function withdraw() {
  const text = approval && version.value?.withdrawal ? withdrawalText(t, version.value.number, version.value.withdrawal) : `${t('portalTeam.withdrawText.ask')} ${t('portalTeam.noMailSent')}`
  if (!await confirm({ title: t('portalTeam.withdrawTitle', { title: title.value }), text, confirmLabel: t('portalTeam.withdraw'), danger: true })) return
  await act(() => $fetch<unknown>(`/api/v1/${approval ? 'deliverable-versions' : 'asks'}/${props.item.id}/withdraw` as string, { method: 'POST' }), t('common.saved'))
  emit('close')
}
</script>

<template>
  <PortalDialog :title="title" :lead="item.number ? t('portalTeam.waiting.version', { n: item.number }) : undefined" @close="emit('close')">
    <p v-if="!canPublish" class="text-sm muted">{{ t('portalTeam.manage.publishersOnly') }}</p>
    <template v-else>
      <form v-submit="saveDate" class="flex flex-wrap items-end gap-2">
        <label class="form-control"><span class="label">{{ t('portalTeam.newDate') }}</span><input v-model="date" type="date" class="input input-sm pointer-coarse:h-11"></label>
        <button class="btn btn-sm pointer-coarse:h-11" :disabled="busy || date === (item.dueDate ?? '')">{{ t('portalTeam.saveDate') }}</button>
      </form>
      <div class="flex flex-wrap items-center gap-2">
        <p v-if="remindedToday" class="text-sm font-semibold flex items-center gap-1" role="status"><AppIcon name="check" :size="14" />{{ t('portalTeam.waiting.remindedToday') }}</p>
        <p v-else-if="blocked" class="text-sm muted">{{ blocked }}</p>
        <button v-else type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="busy" @click="remind">{{ t('portalTeam.waiting.remind') }}</button>
      </div>
    </template>
    <div class="flex flex-wrap items-center gap-2 border-t border-(--line) pt-3">
      <template v-if="item.deliverableId">
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="emit('next', item.deliverableId)">{{ t('portalTeam.nextVersion', { n: (files.find(d => d.id === item.deliverableId)?.versions[0]?.number ?? 0) + 1 }) }}</button>
        <button type="button" class="btn btn-sm btn-ghost pointer-coarse:h-11" @click="emit('file', item.deliverableId)">{{ t('portalTeam.manage.details') }}</button>
      </template>
      <button v-if="canPublish" type="button" class="btn btn-sm btn-ghost pointer-coarse:h-11 ml-auto" :disabled="busy" @click="withdraw">{{ t('portalTeam.withdraw') }}</button>
    </div>
  </PortalDialog>
</template>
