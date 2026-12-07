<script setup lang="ts">
// A sample of the app in a theme being edited or imported (themes OR-3): buttons, a field, a card, status pills, an
// alert and a piece of Today's timeline. The colours are the CSS custom properties the server computed (`variables` of
// a `preview: true` answer), set on this box only: the rest of the app keeps its own theme while editing. The sample is
// `inert` (a picture, not controls: nothing to tab into); the contrast report next to it says the same in text.
const props = defineProps<{ variables: Record<string, string> | null }>()
const { t } = useI18n()

/** Only custom properties and `color-scheme`, as the server sends them; nothing else reaches the style. */
const style = computed(() => Object.fromEntries(Object.entries(props.variables ?? {}).filter(([k, v]) => (k.startsWith('--') || k === 'color-scheme') && /^[\w\s#%(),.-]+$/.test(v))))
</script>

<template>
  <section class="flex flex-col gap-2" aria-labelledby="theme-preview-title">
    <h3 id="theme-preview-title" class="text-sm font-semibold">{{ t('settings.themes.preview.title') }}</h3>
    <p class="text-meta muted">{{ t('settings.themes.preview.help') }}</p>
    <div class="theme-sample" :style="style" inert data-theme-sample>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-sm btn-primary">{{ t('settings.themes.preview.primary') }}</button>
        <button type="button" class="btn btn-sm">{{ t('settings.themes.preview.normal') }}</button>
      </div>
      <label class="form-control">
        <span class="label">{{ t('settings.themes.preview.field') }}</span>
        <input class="input input-sm w-full" :value="t('settings.themes.preview.fieldValue')" readonly>
      </label>
      <div class="card bg-base-100">
        <div class="card-body gap-1 p-3">
          <p class="font-semibold">{{ t('settings.themes.preview.card') }}</p>
          <p class="text-meta muted">{{ t('settings.themes.preview.cardText') }}</p>
          <div class="flex flex-wrap gap-1.5 mt-1">
            <span class="status-pill status-ready px-2 text-meta">{{ t('settings.themes.preview.ready') }}</span>
            <span class="status-pill status-in_progress px-2 text-meta">{{ t('settings.themes.preview.inProgress') }}</span>
            <span class="status-pill status-blocked px-2 text-meta">{{ t('settings.themes.preview.blocked') }}</span>
            <span class="status-pill status-done px-2 text-meta">{{ t('settings.themes.preview.done') }}</span>
          </div>
        </div>
      </div>
      <p class="alert alert-warning text-sm">{{ t('settings.themes.preview.alert') }}</p>
      <div class="flex flex-col gap-1">
        <p class="text-meta font-semibold">{{ t('settings.themes.preview.today') }}</p>
        <div class="sample-block tone tone-0"><span class="num">09:00</span> {{ t('settings.themes.preview.block1') }}</div>
        <div class="sample-block tone tone-2"><span class="num">10:30</span> {{ t('settings.themes.preview.block2') }}</div>
        <div class="sample-block tone tone-4"><span class="num">12:00</span> {{ t('settings.themes.preview.block3') }}</div>
        <p class="text-meta" style="color: var(--late)">{{ t('settings.themes.preview.late') }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* The structure tokens main.css derives on :root from the page's colours, derived again from the sample's own. */
.theme-sample {
  --ink: var(--color-base-content);
  --line: color-mix(in oklab, var(--color-base-content) 14%, transparent);
  --field-line: color-mix(in oklab, var(--color-base-content) 62%, transparent);
  --muted: color-mix(in oklab, var(--color-base-content) 76%, transparent);
  --hover: color-mix(in oklab, var(--color-base-content) 6%, transparent);
  --hatch: color-mix(in oklab, var(--color-base-content) 16%, transparent);
  --tone-now: var(--tone-sky); --tone-running: var(--tone-sage);
  display: flex; flex-direction: column; gap: 0.75rem; padding: 0.75rem;
  background: var(--color-base-200); color: var(--color-base-content);
  border: 1.5px solid var(--color-base-300); border-radius: var(--radius-box);
}
.sample-block { padding: 0.375rem 0.5rem; border-radius: var(--radius-field); font-size: 0.875rem; }
</style>
