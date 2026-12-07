<script setup lang="ts">
// El meu compte › Aparença (themes OR-1): a group of radio buttons, one per theme, each with its name, four of its
// colours and «Clar»/«Fosc» in text. Picking one draws the app in it at once and saves it to the account
// (`PATCH /me/preferences`); arrows move and pick, as radio buttons do. The colours are decoration: the name says it.
import { THEME_PRESETS, isThemePresetId, themePreset } from '#shared/utils/theme-presets'

const { t } = useI18n()
const me = useMe()
const settings = useSettings()
const toasts = useToasts()

/** '' = the installation's theme (null on the server). */
const chosen = computed(() => me.value?.theme ?? '')
const custom = computed(() => (chosen.value && !isThemePresetId(chosen.value) ? chosen.value : null))
const presetName = (id: string) => t(`settings.appearance.preset.${id}`)
const installationName = computed(() => {
  const d = settings.value?.defaultTheme ?? 'auto'
  return isThemePresetId(d) ? presetName(d) : t('settings.appearance.custom')
})
const baseLabel = (id: string) => {
  if (id === 'auto') return t('settings.appearance.system')
  const p = themePreset(id)
  return p ? t(p.base === 'dark' ? 'settings.appearance.dark' : 'settings.appearance.light') : ''
}
/** Four colours that tell a theme apart: page, card, text and action. */
const swatch = (id: string) => {
  const c = themePreset(id)?.colors
  return c ? [c.background, c.surface, c.text, c.primary] : []
}

const options = computed(() => [
  { value: '', name: t('settings.appearance.installation'), detail: t('settings.appearance.installationHelp', { name: installationName.value }), colors: swatch(settings.value?.defaultTheme ?? 'auto') },
  ...THEME_PRESETS.map(p => ({ value: p.id as string, name: presetName(p.id), detail: baseLabel(p.id), colors: swatch(p.id) })),
  ...(custom.value ? [{ value: custom.value, name: t('settings.appearance.custom'), detail: t('settings.appearance.customInUse'), colors: [] as string[] }] : []),
])

// Pick: drawn at once, saved once the arrows stop (or at once with Enter, or when leaving the page), so moving through
// the list sends one change and says «Tema desat.» once. Only the answer to the latest save counts.
let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined
let pending: { theme: string | null, before: Me } | null = null
function pick(value: string, now = false) {
  if (!me.value) return
  if (value !== chosen.value) {
    const theme = value || null
    const own = theme ? presetTheme(theme) : presetTheme(settings.value?.defaultTheme ?? 'auto')
    pending = { theme, before: pending?.before ?? me.value }
    me.value = { ...me.value, theme, ...(own ? { activeTheme: own } : {}) }
  }
  clearTimeout(timer)
  if (pending) timer = setTimeout(save, now ? 0 : 400)
}
async function save() {
  if (!pending) return
  const { theme, before } = pending
  pending = null
  const mine = ++seq
  try {
    const res = await $fetch<Me>('/api/v1/me/preferences' as string, { method: 'PATCH', body: { theme } })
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
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="appearance-title">
    <div class="card-body gap-3">
      <h2 id="appearance-title" class="section-title">{{ t('settings.appearance.theme') }}</h2>
      <p id="appearance-help" class="text-sm">{{ t('settings.appearance.help') }}</p>
      <div role="radiogroup" aria-labelledby="appearance-title" aria-describedby="appearance-help" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <label v-for="o in options" :key="o.value || 'installation'" class="theme-option" :data-theme-option="o.value || 'installation'">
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
</template>

<style scoped>
.theme-option { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.75rem; border: 1.5px solid var(--line); border-radius: var(--radius-box); cursor: pointer; }
.theme-option:hover { background: var(--hover); }
/* The current one: the ink outline and a «Actual» badge (never colour alone). */
.theme-option:has(input:checked) { border-color: var(--color-base-content); box-shadow: inset 0 0 0 1px var(--color-base-content); }
.theme-option:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
.theme-chip { width: 1.75rem; height: 1.25rem; border-radius: 0.375rem; border: 1.5px solid var(--color-base-300); }
</style>
