<script setup lang="ts">
// The project's portal as the client sees it, inside the team's page (client-portal B24–B26, J8): the client's own
// pages in a frame, as they would be with everything prepared published or as they are now, in a computer's width or a
// phone's. Nothing in it acts; the team marks ask this page to open a dialog.
import { PREVIEW_REFRESH, type FrameMessage, type PreviewMark, type PreviewView } from '~/utils/portal-preview'

const view = defineModel<PreviewView>('view', { required: true })
// `sample`: nobody can come in, so what is shown is nobody's view in particular.
const props = defineProps<{ projectId: string, drafts: number, state: 'not_open' | 'open' | 'paused', sample: boolean }>()
const emit = defineEmits<{ mark: [mark: PreviewMark] }>()
const { t } = useI18n()

const start = `/portal/projects/${props.projectId}?preview=${view.value}`
const frame = ref<HTMLIFrameElement>()
const phone = ref(false)
// Only in the browser: the frame is a second page of the app, not something to render with this one.
const ready = ref(false)

// The other view of the page being looked at; replaced, so the browser's «back» does not walk the frame.
watch(view, (next) => {
  const at = frame.value?.contentWindow?.location
  if (!at) return
  const query = new URLSearchParams(at.search)
  query.set('preview', next)
  at.replace(`${at.pathname}?${query}`)
})
function listen(e: MessageEvent<FrameMessage>) {
  if (e.origin === location.origin && e.source === frame.value?.contentWindow && e.data?.portalPreview) emit('mark', e.data.portalPreview)
}
onMounted(() => { window.addEventListener('message', listen); ready.value = true })
onBeforeUnmount(() => window.removeEventListener('message', listen))
defineExpose({ refresh: () => frame.value?.contentWindow?.postMessage(PREVIEW_REFRESH, location.origin) })

const VIEWS = computed(() => [
  { value: 'draft' as const, label: props.drafts ? t('portalTeam.preview.willBeN', { n: props.drafts }, props.drafts) : t('portalTeam.preview.willBe') },
  { value: 'live' as const, label: t(props.state === 'open' ? 'portalTeam.preview.now' : 'portalTeam.preview.whenOpen') },
])
const option = 'btn btn-sm join-item gap-1.5 shrink min-w-0 h-auto min-h-8 whitespace-normal pointer-coarse:min-h-11'
</script>

<template>
  <section class="flex flex-col gap-3 min-w-0" :aria-label="t('portalTeam.preview.title')">
    <div class="flex flex-wrap items-center gap-2">
      <div class="join max-w-full" role="group" :aria-label="t('portalTeam.preview.mode')">
        <button v-for="v in VIEWS" :key="v.value" type="button" :class="[option, { 'pick-on': view === v.value }]" :aria-pressed="view === v.value" @click="view = v.value">
          <AppIcon v-if="view === v.value" name="check" :size="14" />{{ v.label }}
        </button>
      </div>
      <div class="join ml-auto max-[899px]:hidden" role="group" :aria-label="t('portalTeam.preview.size')">
        <button type="button" :class="[option, { 'pick-on': !phone }]" :aria-pressed="!phone" @click="phone = false">{{ t('portalTeam.preview.computer') }}</button>
        <button type="button" :class="[option, { 'pick-on': phone }]" :aria-pressed="phone" @click="phone = true">{{ t('portalTeam.preview.phone') }}</button>
      </div>
    </div>
    <p v-if="sample" class="text-sm muted flex items-center gap-2"><AppIcon name="help" :size="14" class="shrink-0" />{{ t('portalTeam.preview.sample') }}</p>
    <!-- On a phone it fits between the header and the bars, so its own tabs stay in reach. -->
    <div class="h-[calc(100dvh-13rem)] min-h-[30rem] max-sm:h-[calc(100dvh-17rem)] max-sm:min-h-80 rounded-box border border-(--edge) overflow-hidden bg-base-200" :class="{ 'w-full max-w-[24.5rem] mx-auto': phone }">
      <iframe v-if="ready" ref="frame" :src="start" :title="t('portalTeam.preview.title')" class="size-full" />
    </div>
  </section>
</template>
