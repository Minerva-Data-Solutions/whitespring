<script setup lang="ts">
// The installation's app icon (installable-app OR-2): the administration picks one square image, sees it as the
// device will show it (square and inside a circle) and saves it; «Treu la icona» returns to the Whitespring mark.
// It is the icon of the installed app, the favicon and the iOS home-screen icon at once.
import { AppIconError, base64Of, drawAppIcons, type AppIconFiles } from '~/utils/app-icon'

interface AppIcon { custom: boolean, icons: AppIconFiles, updatedAt: string | null }
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const settings = useSettings()
// The same request the app shell made: refreshing it changes the favicon without a reload.
const { data: pub, refresh } = usePublicSettings()
// Its own state: writing the change into `settings` would make the General form next to this card copy the saved
// values over what is being typed there. A later save of that form brings fresh settings, and this follows them.
const custom = ref(!!settings.value?.appIconUpdatedAt)
watch(() => settings.value?.appIconUpdatedAt, (at) => { custom.value = !!at })
const picker = ref<HTMLInputElement>()
const draft = shallowRef<AppIconFiles | null>(null)
const problem = ref('')
const busy = ref(false)
// What is on screen: the image just chosen, else the icon in use.
const shown = computed(() => draft.value ?? pub.value?.appIcons)

async function choose() {
  const file = picker.value?.files?.[0]
  draft.value = null
  problem.value = ''
  if (!file) return
  try { draft.value = await drawAppIcons(file) }
  catch (e) {
    if (!(e instanceof AppIconError)) console.error('[app-icon] could not read the image', (e as Error).name)
    problem.value = t(`settings.appIcon.${e instanceof AppIconError ? e.problem : 'type'}`)
  }
}
function discard() {
  draft.value = null
  problem.value = ''
  if (picker.value) picker.value.value = ''
}
async function apply(request: () => Promise<AppIcon>, done: string) {
  busy.value = true
  try {
    const res = await request()
    custom.value = res.custom
    await refresh()
    discard()
    toasts.success(done)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
const save = () => draft.value && apply(() => $fetch<AppIcon>('/api/v1/settings/app-icon' as string, { method: 'PUT', body: Object.fromEntries(Object.entries(draft.value!).map(([k, url]) => [k, base64Of(url)])) }), t('settings.appIcon.saved'))
async function remove() {
  if (!await confirm({ title: t('settings.appIcon.removeTitle'), text: t('settings.appIcon.removeText'), confirmLabel: t('settings.appIcon.remove'), danger: true })) return
  await apply(() => $fetch<AppIcon>('/api/v1/settings/app-icon' as string, { method: 'DELETE' }), t('settings.appIcon.removed'))
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="app-icon-title">
    <div class="card-body gap-4">
      <div>
        <h3 id="app-icon-title" class="section-title">{{ t('settings.appIcon.title') }}</h3>
        <p id="app-icon-help" class="muted text-sm mt-1">{{ t('settings.appIcon.help') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-4">
        <!-- As a device shows it: the icon as it is, and the «maskable» one cut to a circle (Android). -->
        <div v-if="shown" class="flex items-center gap-4">
          <figure class="flex flex-col items-center gap-1">
            <img :src="shown.png192" :alt="t('settings.appIcon.previewSquare')" width="64" height="64" class="size-16 rounded-[22%] border border-[var(--line)]">
            <figcaption class="text-meta muted">{{ t('settings.appIcon.shapeSquare') }}</figcaption>
          </figure>
          <figure class="flex flex-col items-center gap-1">
            <img :src="shown.maskable512" :alt="t('settings.appIcon.previewRound')" width="64" height="64" class="size-16 rounded-full border border-[var(--line)]">
            <figcaption class="text-meta muted">{{ t('settings.appIcon.shapeRound') }}</figcaption>
          </figure>
        </div>
        <div class="flex flex-col gap-2 min-w-0 flex-1">
          <p class="text-sm font-semibold" role="status">{{ draft ? t('settings.appIcon.stateDraft') : custom ? t('settings.appIcon.stateCustom') : t('settings.appIcon.stateDefault') }}</p>
          <label class="form-control">
            <span class="label">{{ t('settings.appIcon.choose') }}</span>
            <input ref="picker" type="file" accept="image/png,image/jpeg,image/webp" class="file-input file-input-sm w-full max-w-sm" aria-describedby="app-icon-help app-icon-problem" :aria-invalid="problem ? 'true' : undefined" :disabled="busy" @change="choose">
          </label>
          <p id="app-icon-problem" role="alert" class="text-sm flex items-start gap-1.5" :class="problem ? '' : 'hidden'"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" /><span>{{ problem }}</span></p>
        </div>
      </div>
      <div class="flex flex-wrap gap-2">
        <button v-if="draft" type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="save">{{ t('settings.appIcon.save') }}</button>
        <button v-if="draft" type="button" class="btn btn-sm" :disabled="busy" @click="discard">{{ t('common.cancel') }}</button>
        <button v-if="custom && !draft" type="button" class="btn btn-sm" :disabled="busy" @click="remove">{{ t('settings.appIcon.remove') }}</button>
      </div>
      <p class="text-meta muted">{{ t('settings.appIcon.installedNote') }}</p>
    </div>
  </section>
</template>
