<script setup lang="ts">
// «Coses ben fetes» on Today (well-done 01, v0.49.0): the card of the day, one from a while ago, and on Fridays what I
// was sent this week with room to write another. Nothing at all when there is neither.
import { kindOfCard, STRIP_ICONS, type DailyKeepsake, type WellDoneCard } from '~/utils/well-done'
const props = defineProps<{ daily: DailyKeepsake | null, week: { cards: WellDoneCard[] } | null }>()
/** `changed`: the card something was done with; none when one was written. */
const emit = defineEmits<{ changed: [id?: string], closed: [] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()

const { notes, state, load } = usePrivateNotes()
onMounted(() => load(props.daily?.noteId))
const note = computed(() => notes.value.find(({ id }) => id === props.daily?.noteId))
const kind = computed(() => (props.daily?.card ? kindOfCard(props.daily.card) : 'private'))
/** A private one stays tied until I ask, today's and tomorrow's. */
const untied = ref<string | null>(null)
const noteText = ref<HTMLElement>()
async function untie(id: string) {
  untied.value = id
  await nextTick()
  noteText.value?.focus()
}

const form = ref<{ open: (options?: { audience?: 'private' | 'person' }) => void } | null>(null)
const closing = ref(false)
async function closeWeek() {
  if (closing.value) return
  closing.value = true
  try {
    await $fetch<unknown>('/api/v1/well-done/week/close' as string, { method: 'POST' })
    emit('closed')
  }
  catch (error) {
    console.error('[well-done] closing the week failed', errorCode(error))
    toasts.error(error)
  }
  finally { closing.value = false }
}
</script>

<template>
  <section v-if="daily" class="daily flex items-start gap-4 rounded-box p-4" :class="`paper-${kind}`" aria-labelledby="h-daily" :data-daily="daily.card?.id ?? daily.noteId">
    <AppIcon :name="STRIP_ICONS[kind]" :size="22" class="mt-0.5 shrink-0" />
    <div class="min-w-0 flex-1 flex flex-col gap-1.5">
      <h2 id="h-daily" tabindex="-1" class="text-sm font-semibold">{{ t('wellDone.today.daily') }}</h2>
      <template v-if="daily.card">
        <p class="daily-text">{{ daily.card.body }}</p>
        <p class="text-sm">{{ t('wellDone.from', { name: daily.card.author.name }) }}<template v-if="daily.card.project"> · <NuxtLink :to="`/projects/${daily.card.project.id}`">{{ daily.card.project.name }}</NuxtLink></template> · <time :datetime="daily.card.createdAt">{{ day(daily.card.createdAt) }}</time></p>
      </template>
      <template v-else-if="note">
        <p v-if="untied === note.id" ref="noteText" tabindex="-1" class="daily-text">{{ note.text ?? t('wellDone.note.unreadable') }}</p>
        <button v-else type="button" class="w-fit min-h-6" @click="untie(note.id)">{{ t('wellDone.today.untie') }}</button>
        <p class="text-sm"><time :datetime="note.createdAt">{{ day(note.createdAt) }}</time></p>
      </template>
      <p v-else-if="state !== 'loading'" class="text-sm">{{ t('wellDone.today.locked') }}</p>
      <NuxtLink to="/well-done" class="text-sm w-fit min-h-6">{{ t(daily.card || note ? 'wellDone.seeAll' : 'wellDone.today.open') }}</NuxtLink>
    </div>
  </section>

  <section v-if="week" class="card bg-base-100 border border-(--edge)" aria-labelledby="h-well-done-week">
    <div class="card-body gap-4 py-4">
      <div class="flex items-start gap-2">
        <div class="mr-auto">
          <h2 id="h-well-done-week" tabindex="-1" class="font-semibold">{{ t('wellDone.today.week') }}</h2>
          <p class="text-sm muted">{{ t(week.cards.length ? 'wellDone.today.weekHelp' : 'wellDone.today.weekEmpty') }}</p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" :aria-label="t('wellDone.today.close')" :disabled="closing" @click="closeWeek"><AppIcon name="close" :size="16" /></button>
      </div>
      <ul v-if="week.cards.length" class="wish-strips"><li v-for="card in week.cards" :key="card.id"><WellDoneCardItem :card="card" @changed="({ id }) => emit('changed', id)" @left="id => emit('changed', id)" /></li></ul>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-sm gap-2" @click="form?.open({ audience: 'private' })"><AppIcon name="lock" :size="16" />{{ t('wellDone.today.forMe') }}</button>
        <button type="button" class="btn btn-sm gap-2" @click="form?.open({ audience: 'person' })"><AppIcon name="heart" :size="16" />{{ t('wellDone.today.forSomeone') }}</button>
      </div>
      <WellDoneForm ref="form" @saved="emit('changed')" />
    </div>
  </section>
</template>

<style scoped>
/* A strip laid on its side: the band goes down the left edge. */
.daily { background: linear-gradient(90deg, var(--paper-band) .625rem, var(--paper) .625rem); color: var(--paper-ink); padding-left: 1.5rem; }
.daily-text { font-size: 1.125rem; line-height: 1.4; font-weight: 500; white-space: pre-wrap; overflow-wrap: anywhere; text-wrap: pretty; }
.daily :is(a, button) { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.daily button { cursor: pointer; font-weight: 600; }
.daily :focus-visible { outline: 2px solid var(--paper-ink); outline-offset: 2px; }
</style>
