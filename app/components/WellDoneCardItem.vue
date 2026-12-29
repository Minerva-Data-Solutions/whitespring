<script setup lang="ts">
// One card opened, with what this person may do with it: decide about one for them, take one about a project, change
// their mind, or edit and withdraw one they wrote. The server says which (`place`, `canEdit`, `canWithdraw`).
import type { CardPlace } from '#shared/utils/well-done'
import { kindOfCard, type WellDoneCard } from '~/utils/well-done'
const props = defineProps<{ card: WellDoneCard }>()
/** `left`: this person no longer has it, or nobody does. */
const emit = defineEmits<{ changed: [card: WellDoneCard], left: [id: string], edit: [card: WellDoneCard] }>()
const { t } = useI18n()
const { day } = useFormat()
const me = useMe()
const toasts = useToasts()
const { confirm } = useConfirm()
const busy = ref(false)

const kind = computed(() => kindOfCard(props.card))
const isMine = computed(() => props.card.author.id === me.value?.id)
/** To whoever wrote it, one for a teammate is one they sent. */
const label = computed(() => t(`wellDone.kinds.${isMine.value && props.card.recipient ? 'sent' : kind.value}`))
const status = computed(() => {
  const { place, delivery } = props.card
  if (place === 'tree' || place === 'mine') return t(`wellDone.place.${place}`)
  return delivery && t(`wellDone.delivery.${delivery}`)
})
/** What it can become from here, the likeliest first. */
const choices = computed((): { place: CardPlace, label: string }[] => {
  const to = (place: CardPlace, label: string) => ({ place, label: t(`wellDone.actions.${label}`) })
  switch (props.card.place) {
    case 'pending': return [to('tree', 'tree'), to('mine', 'mine'), to('none', 'none')]
    case 'none': return [to('tree', 'tree'), to('mine', 'mine')]
    case 'tree': return [to('mine', 'takeDown'), to('none', 'letGo')]
    case 'mine': return [to('tree', 'tree'), to('none', 'letGo')]
    default: return []
  }
})

async function run(work: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  try { await work() }
  catch (error) {
    console.error('[well-done] card action failed', errorCode(error))
    toasts.error(error)
    // Decided or rewritten somewhere else: what is on screen is read again.
    if (['stale', 'card_closed', 'not_found'].includes(errorCode(error))) emit('changed', props.card)
  }
  finally { busy.value = false }
}
async function put(place: CardPlace) {
  const asked = props.card // what they saw when they were asked, whatever arrives meanwhile
  if (place === 'none') {
    const word = asked.place === 'pending' ? 'discard' : 'letGo'
    if (!await confirm({ title: t(`wellDone.${word}Title`), text: t(`wellDone.${word}Text`), confirmLabel: t(`wellDone.actions.${asked.place === 'pending' ? 'none' : 'letGo'}`) })) return
  }
  await run(async () => {
    const saved = await $fetch<WellDoneCard>(`/api/v1/well-done/${asked.id}/place` as string, { method: 'PUT', body: { place, placedAt: asked.placedAt, version: asked.version } })
    toasts.success(t(`wellDone.done.${place}`))
    if (place === 'none') emit('left', saved.id)
    else emit('changed', saved)
  })
}
async function withdraw() {
  const { id, version } = props.card
  if (!await confirm({ title: t('wellDone.withdrawTitle'), text: t('wellDone.withdrawText'), confirmLabel: t('wellDone.actions.withdraw'), danger: true })) return
  await run(async () => {
    await $fetch<unknown>(`/api/v1/well-done/${id}/withdraw` as string, { method: 'POST', body: { version } })
    toasts.success(t('wellDone.withdrawn'))
    emit('left', id)
  })
}
</script>

<template>
  <article class="flex flex-col gap-2 w-full max-w-60" :data-card="card.id" tabindex="-1" :aria-label="`${label}, ${day(card.createdAt)}`">
    <WishStrip :kind="kind" :label="label">
      <p class="wish-text">{{ card.body }}</p>
      <p class="wish-by">
        <span v-if="card.recipient && card.recipient.id !== me?.id">{{ t('wellDone.to', { name: card.recipient.name }) }}<br></span>
        <span v-if="!isMine">{{ t('wellDone.from', { name: card.author.name }) }}<br></span>
        <NuxtLink v-if="card.project" :to="`/projects/${card.project.id}`">{{ card.project.name }}</NuxtLink><br v-if="card.project">
        <time class="wish-when" :datetime="card.createdAt">{{ day(card.createdAt) }}</time>
      </p>
    </WishStrip>
    <p v-if="status" class="text-meta muted">{{ status }}</p>
    <div v-if="choices.length || card.canEdit || card.canWithdraw" class="flex flex-wrap gap-1.5">
      <button v-for="({ place, label }, i) in choices" :key="place" type="button" class="btn btn-sm" :class="card.place === 'pending' && i === 0 ? 'btn-primary' : ''" :disabled="busy" @click="put(place)">{{ label }}</button>
      <button v-if="card.canEdit" type="button" class="btn btn-ghost btn-sm" @click="emit('edit', card)">{{ t('common.edit') }}</button>
      <button v-if="card.canWithdraw" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="withdraw">{{ t('wellDone.actions.withdraw') }}</button>
    </div>
  </article>
</template>
