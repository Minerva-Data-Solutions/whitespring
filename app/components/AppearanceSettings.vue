<script setup lang="ts">
// El meu compte › Aparença (themes OR-1, OR-3): a group of radio buttons, one per theme — the installation's, the
// presets, then my own themes and the ones shared with the team — each with its name, four of its colours and
// «Clar»/«Fosc» in text. Picking one draws the app in it at once and saves it to the account (`PATCH /me/preferences`);
// arrows move and pick, as radio buttons do. The colours are decoration: the name says it. Below, «Temes propis»:
// «Nou tema», «Importar JSON», and per theme «Exporta JSON» and, for the ones I manage, «Edita» and «Arxiva»
// (confirmed); my archived themes can be brought back.
import { THEME_PRESETS, isThemePresetId, themePreset } from '#shared/utils/theme-presets'

const { t } = useI18n()
const me = useMe()
const settings = useSettings()
const toasts = useToasts()
const { confirm } = useConfirm()
const { data: themes } = await useThemes()
const { data: archived } = await useArchivedThemes()

const editor = ref<{ openNew: (base?: 'light' | 'dark') => void, openEdit: (theme: Theme) => void, openImport: () => void }>()
const own = computed(() => (themes.value ?? []).filter(x => !x.preset))
const ownById = computed(() => new Map(own.value.map(x => [x.id, x])))

/** '' = the installation's theme (null on the server). */
const chosen = computed(() => me.value?.theme ?? '')
const presetName = (id: string) => t(`settings.appearance.preset.${id}`)
const baseName = (b: 'light' | 'dark') => t(b === 'dark' ? 'settings.appearance.dark' : 'settings.appearance.light')
const themeName = (id: string) => (isThemePresetId(id) ? presetName(id) : ownById.value.get(id)?.name ?? t('settings.appearance.custom'))
const installationName = computed(() => themeName(settings.value?.defaultTheme ?? 'auto'))
const baseLabel = (id: string) => {
  if (id === 'auto') return t('settings.appearance.system')
  const p = themePreset(id)
  return p ? baseName(p.base) : ''
}
/** Four colours that tell a theme apart: page, card, text and action. */
const swatch = (id: string) => {
  const c = themePreset(id)?.colors ?? ownById.value.get(id)?.colors
  return c ? [c.background, c.surface, c.text, c.primary] : []
}
const who = (x: Theme) => (x.mine ? (x.shared ? t('settings.themes.shared') : t('settings.themes.private')) : t('settings.themes.by', { name: x.ownerName ?? '' }))

const options = computed(() => [
  { value: '', name: t('settings.appearance.installation'), detail: t('settings.appearance.installationHelp', { name: installationName.value }), colors: swatch(settings.value?.defaultTheme ?? 'auto') },
  ...THEME_PRESETS.map(p => ({ value: p.id as string, name: presetName(p.id), detail: baseLabel(p.id), colors: swatch(p.id) })),
  ...own.value.map(x => ({ value: x.id, name: x.name, detail: t('settings.themes.detail', { base: baseName(x.base), who: who(x) }), colors: swatch(x.id) })),
  // A theme chosen that the list no longer has (not loaded yet, or just archived elsewhere).
  ...(chosen.value && !isThemePresetId(chosen.value) && !ownById.value.has(chosen.value)
    ? [{ value: chosen.value, name: t('settings.appearance.custom'), detail: t('settings.appearance.customInUse'), colors: [] as string[] }]
    : []),
])

// Pick: drawn at once, saved once the arrows stop (or at once with Enter, or when leaving the page), so moving through
// the list sends one change and says «Tema desat.» once. Only the answer to the latest save counts. A theme of one's
// own is drawn with the CSS the server sends back, so it is saved at once. Saves go one after another (the server ends
// with the last pick) and a new pick makes every earlier answer stale.
let seq = 0
let chain: Promise<unknown> = Promise.resolve()
let timer: ReturnType<typeof setTimeout> | undefined
let pending: { theme: string | null, before: Me } | null = null
/**
 * The old theme crosses over to the new one in 200 ms (a view transition: two snapshots, nothing restyled frame by frame;
 * main.css › `::view-transition-*`). None with reduced motion, without view transitions, or while the arrows move
 * through the list (a pick within 400 ms of the last one is drawn at once).
 */
let lastPick = 0
function fadeTheme(update: () => void) {
  const quick = performance.now() - lastPick < 400
  lastPick = performance.now()
  if (quick || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  const root = document.documentElement
  document.startViewTransition(() => new Promise<void>((resolve) => {
    // The theme lands on <html> a render later; the new snapshot waits for it (or 250 ms, when nothing changes there).
    const watch = new MutationObserver(() => { watch.disconnect(); resolve() })
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    setTimeout(() => { watch.disconnect(); resolve() }, 250)
    update()
  }))
}
function pick(value: string, now = false) {
  if (!me.value) return
  if (value !== chosen.value) {
    const theme = value || null
    const preset = theme ? presetTheme(theme) : presetTheme(settings.value?.defaultTheme ?? 'auto')
    pending = { theme, before: pending?.before ?? me.value }
    seq++
    const next = { ...me.value, theme, ...(preset ? { activeTheme: preset } : {}) }
    fadeTheme(() => { me.value = next })
    if (!preset) now = true
  }
  clearTimeout(timer)
  if (pending) timer = setTimeout(save, now ? 0 : 400)
}
async function save() {
  if (!pending) return
  const { theme, before } = pending
  pending = null
  const mine = seq
  const run = chain.then(() => $fetch<Me>('/api/v1/me/preferences' as string, { method: 'PATCH', body: { theme } }))
  chain = run.catch(() => {})
  try {
    const res = await run
    if (mine === seq) {
      me.value = res
      toasts.success(t('settings.appearance.saved'))
    }
  }
  catch (e) {
    if (mine === seq) me.value = before
    toasts.error(e)
  }
}
onBeforeUnmount(() => { clearTimeout(timer); void save() })

// ---- own themes
const busy = ref('')
async function archive(x: Theme) {
  if (!await confirm({ title: t('settings.themes.archiveConfirm.title', { name: x.name }), text: t('settings.themes.archiveConfirm.text'), confirmLabel: t('settings.themes.archiveConfirm.confirm'), danger: true })) return
  busy.value = x.id
  try {
    await $fetch(`/api/v1/themes/${x.id}/archive` as string, { method: 'POST' })
    await refreshThemes(x.id)
    toasts.success(t('settings.themes.archivedDone'))
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = '' }
}
async function restore(x: Theme) {
  busy.value = x.id
  try {
    await $fetch(`/api/v1/themes/${x.id}/restore` as string, { method: 'POST' })
    await refreshThemes(x.id)
    toasts.success(t('settings.themes.restored'))
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = '' }
}
const exportUrl = (x: Theme) => `/api/v1/themes/${x.id}?format=export`
</script>

<template>
  <div class="flex flex-col gap-4">
    <section class="card bg-base-100" aria-labelledby="appearance-title">
      <div class="card-body gap-3">
        <h2 id="appearance-title" class="section-title">{{ t('settings.appearance.theme') }}</h2>
        <p id="appearance-help" class="text-sm">{{ t('settings.appearance.help') }}</p>
        <div role="radiogroup" aria-labelledby="appearance-title" aria-describedby="appearance-help" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label v-for="o in options" :key="o.value || 'installation'" class="theme-option" :class="{ 'is-current': chosen === o.value }" :data-theme-option="o.value || 'installation'">
            <input type="radio" name="theme" class="sr-only" :value="o.value" :checked="chosen === o.value" @change="pick(o.value)" @keydown.enter.prevent="pick(o.value, true)">
            <span class="flex gap-1" aria-hidden="true">
              <span v-for="(c, i) in o.colors" :key="i" class="theme-chip" :style="{ background: c }" />
            </span>
            <span class="flex items-center gap-2 font-semibold">
              {{ o.name }}
              <span v-if="chosen === o.value" class="badge badge-sm badge-ghost"><AppIcon name="check" :size="12" />{{ t('settings.appearance.current') }}</span>
            </span>
            <span class="text-meta muted">{{ o.detail }}</span>
          </label>
        </div>
      </div>
    </section>

    <section class="card bg-base-100" aria-labelledby="own-themes-title">
      <div class="card-body gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="own-themes-title" class="section-title">{{ t('settings.themes.title') }}</h2>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-sm" @click="editor?.openNew(me?.activeTheme?.base === 'dark' ? 'dark' : 'light')"><AppIcon name="plus" :size="14" />{{ t('settings.themes.new') }}</button>
            <button type="button" class="btn btn-sm" @click="editor?.openImport()">{{ t('settings.themes.importButton') }}</button>
          </div>
        </div>
        <p class="text-sm">{{ t('settings.themes.help') }}</p>
        <ul v-if="own.length" class="rows" data-own-themes>
          <li v-for="x in own" :key="x.id" class="flex flex-wrap items-center gap-x-3 gap-y-1" :data-theme-row="x.id">
            <span class="flex gap-1" aria-hidden="true"><span v-for="(c, i) in swatch(x.id)" :key="i" class="theme-chip" :style="{ background: c }" /></span>
            <span class="flex flex-col min-w-0 mr-auto">
              <span class="font-semibold truncate">{{ x.name }}</span>
              <span class="text-meta muted">{{ t('settings.themes.detail', { base: baseName(x.base), who: who(x) }) }}</span>
            </span>
            <span class="flex flex-wrap gap-1">
              <button v-if="x.canManage" type="button" class="btn btn-ghost btn-xs" :aria-label="t('settings.themes.editLabel', { name: x.name })" @click="editor?.openEdit(x)">{{ t('settings.themes.edit') }}</button>
              <a class="btn btn-ghost btn-xs" :href="exportUrl(x)" download :aria-label="t('settings.themes.exportLabel', { name: x.name })">{{ t('settings.themes.export') }}</a>
              <button v-if="x.canManage" type="button" class="btn btn-ghost btn-xs" :disabled="busy === x.id" :aria-label="t('settings.themes.archiveLabel', { name: x.name })" @click="archive(x)">{{ t('settings.themes.archive') }}</button>
            </span>
          </li>
        </ul>
        <p v-else class="text-sm muted">{{ t('settings.themes.none') }}</p>
        <section v-if="archived?.length" class="flex flex-col gap-1" aria-labelledby="archived-themes-title">
          <h3 id="archived-themes-title" class="text-sm font-semibold">{{ t('settings.themes.archived') }}</h3>
          <p class="text-meta muted">{{ t('settings.themes.archivedHelp') }}</p>
          <ul class="rows" data-archived-themes>
            <li v-for="x in archived" :key="x.id" class="flex flex-wrap items-center gap-3">
              <span class="mr-auto">{{ x.name }}</span>
              <button type="button" class="btn btn-ghost btn-xs" :disabled="busy === x.id" :aria-label="t('settings.themes.restoreLabel', { name: x.name })" @click="restore(x)">{{ t('settings.themes.restore') }}</button>
            </li>
          </ul>
        </section>
      </div>
    </section>
    <ThemeEditor ref="editor" />
  </div>
</template>

<style scoped>
.theme-option { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.75rem; border: 1.5px solid var(--line); border-radius: var(--radius-box); cursor: pointer; }
.theme-option:hover { background: var(--hover); }
/* The current one: the selected outline and a «Actual» badge (never colour alone). From the saved choice, not the radio,
   so the theme's crossfade carries the selection over with everything else. */
.theme-option.is-current { border-color: var(--sel-edge); background: var(--sel-sub-bg); box-shadow: inset 0 0 0 1px var(--sel-edge); }
/* On the tint the secondary line takes the text colour at 90 %: the usual 76 % falls under 4.5:1 there (Nord). */
.theme-option.is-current .muted { color: color-mix(in oklab, var(--sel-fg) 90%, transparent); }
.theme-option:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
.theme-chip { width: 1.75rem; height: 1.25rem; border-radius: 0.375rem; border: 1.5px solid var(--color-base-300); }
</style>
