<script setup lang="ts">
// The theme editor (themes OR-3, spec decisions 4–7): a dialog to create a theme (from a base), edit one I manage, or
// import one (Whitespring's JSON or a DaisyUI 5 theme) and then edit it before saving. Each colour has the browser's
// colour picker and a hex field kept in step, and «Per defecte» to take it from the base again. While editing, the
// server answers what the theme would be (`POST /themes` with `preview: true`, debounced; only the latest answer
// counts): its CSS variables, which ThemePreview sets on its sample only, and the contrast report, shown in text with
// each ratio. «Desa» stays off while a required check fails. Creating sends an `Idempotency-Key`; editing, the `version`
// (409 stale: said, and the current theme is loaded again). A native <dialog>: focus stays inside, Esc closes it and
// focus goes back to whatever opened it.
const emit = defineEmits<{ saved: [theme: Theme] }>()
const { t } = useI18n()
const message = useErrorMessage()
const toasts = useToasts()

const dialog = ref<HTMLDialogElement>()
const nameInput = ref<HTMLInputElement>()
const importArea = ref<HTMLTextAreaElement>()
const form = reactive({
  open: false, mode: 'edit' as 'edit' | 'import', id: null as string | null, version: null as number | null,
  name: '', base: 'light' as 'light' | 'dark', shared: false, busy: false,
})
/** Whether the theme being edited was shared when opened: un-sharing it asks first (others may have it chosen). */
let wasShared = false
const { confirm } = useConfirm()
/** The theme's own colours (`#rrggbb`); the rest come from the base. */
const own = ref<ThemeColorMap>({})
/** What is being typed in a hex field, until it leaves it (valid or not). */
const drafts = ref<ThemeColorMap>({})
const error = ref('')
let opener: HTMLElement | null = null

defineExpose({ openNew, openEdit, openImport })

function show(mode: 'edit' | 'import') {
  opener = document.activeElement as HTMLElement | null
  error.value = ''
  form.open = true
  form.mode = mode
  form.busy = false
  void nextTick(() => {
    if (!dialog.value?.open) dialog.value?.showModal()
    ;(mode === 'import' ? importArea.value : nameInput.value)?.focus()
  })
}
function fill(v: { id?: string | null, version?: number | null, name: string, base: 'light' | 'dark', shared?: boolean, ownColors: ThemeColorMap }) {
  Object.assign(form, { id: v.id ?? null, version: v.version ?? null, name: v.name, base: v.base, shared: v.shared ?? false })
  wasShared = !!v.id && (v.shared ?? false)
  own.value = { ...v.ownColors }
  drafts.value = {}
  result.value = null
}
function openNew(base: 'light' | 'dark' = 'light') {
  fill({ name: '', base, ownColors: {} })
  show('edit')
}
function openEdit(theme: Theme) {
  fill({ id: theme.id, version: theme.version, name: theme.name, base: theme.base, shared: theme.shared, ownColors: theme.ownColors })
  show('edit')
}
function openImport() {
  importText.value = ''
  imported.value = null
  importError.value = ''
  show('import')
}
function onClose() {
  form.open = false
  clearTimeout(timer)
  seq++
  opener?.focus?.()
  opener = null
}

// ---- colours
const colorName = (k: ThemeColorKey) => t(`settings.themes.colors.${k}`)
/** What a colour is now: the theme's own, else its base's (the server resolves it the same way). */
const shown = (k: ThemeColorKey) => own.value[k] ?? baseColors(form.base)[k]
const hexValue = (k: ThemeColorKey) => drafts.value[k] ?? shown(k)
const invalid = (k: ThemeColorKey) => drafts.value[k] !== undefined && drafts.value[k]!.trim() !== '' && !isHexColor(drafts.value[k]!)
const anyInvalid = computed(() => THEME_COLOR_KEYS.some(invalid))

function typed(k: ThemeColorKey, v: string) {
  drafts.value = { ...drafts.value, [k]: v }
  if (isHexColor(v)) own.value = { ...own.value, [k]: longHex(v) }
}
function left(k: ThemeColorKey) {
  const v = drafts.value[k]
  if (v === undefined) return
  if (!v.trim()) return reset(k)
  if (!isHexColor(v)) return
  const { [k]: _, ...rest } = drafts.value
  drafts.value = rest
}
function picked(k: ThemeColorKey, v: string) {
  own.value = { ...own.value, [k]: v.toLowerCase() }
  const { [k]: _, ...rest } = drafts.value
  drafts.value = rest
}
function reset(k: ThemeColorKey) {
  const { [k]: _o, ...ownRest } = own.value
  const { [k]: _d, ...draftRest } = drafts.value
  own.value = ownRest
  drafts.value = draftRest
}

// ---- the server's answer while editing (writes nothing)
const result = shallowRef<ThemePreviewResult | null>(null)
const state = ref<'idle' | 'pending' | 'invalid' | 'error'>('pending')
const stateError = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0
/** The check waiting for its debounce (`run` now), or the one on its way: «Desa» waits for it instead of guessing. */
let due: (() => Promise<void>) | null = null
let inflight: Promise<void> | null = null
function ask() {
  clearTimeout(timer)
  const mine = ++seq
  due = null
  if (!form.open || form.mode !== 'edit') return
  if (anyInvalid.value) { state.value = 'invalid'; return }
  state.value = 'pending'
  const body = { name: form.name.trim() || t('settings.themes.editor.untitled'), base: form.base, colors: own.value, preview: true }
  const run = () => {
    clearTimeout(timer)
    due = null
    inflight = (async () => {
      try {
        const r = await $fetch<ThemePreviewResult>('/api/v1/themes' as string, { method: 'POST', body })
        if (mine !== seq) return
        result.value = r
        state.value = 'idle'
      }
      catch (e) {
        if (mine !== seq) return
        stateError.value = message(e)
        state.value = 'error'
      }
    })()
    return inflight
  }
  due = run
  timer = setTimeout(run, 300)
}
watch(() => [form.open, form.mode, form.name, form.base, own.value, drafts.value], ask)
onBeforeUnmount(() => clearTimeout(timer))

const report = computed(() => (state.value === 'idle' ? result.value?.contrast ?? null : null))
const nf = computed(() => new Intl.NumberFormat('ca', { maximumFractionDigits: 2 }))
const pairLabel = (pair: string) => {
  const [fg, bg] = pair.split('/') as [ThemeColorKey, ThemeColorKey]
  return t('settings.themes.contrast.pair', { fg: colorName(fg), bg: colorName(bg) })
}
const verdict = (c: ContrastCheck) => (c.ok ? 'ok' : c.required ? 'error' : 'warning')
const errors = computed(() => report.value?.checks.filter(c => !c.ok && c.required).length ?? 0)

/** Why «Desa» is off, in words (the button says it through aria-describedby). */
const blocked = computed(() => {
  if (!form.name.trim() || anyInvalid.value) return t('settings.themes.editor.invalid')
  if (state.value === 'error') return stateError.value
  // While a change is being checked, the last answer stands (no flicker); saving waits for the new one.
  if (result.value && !result.value.contrast.ok && state.value !== 'invalid') return t('settings.themes.editor.blocked')
  return ''
})

async function save() {
  // One save at a time: busy before the first wait, so a second «Desa» (or Enter) while the check is pending does nothing.
  if (form.busy) return
  form.busy = true
  try {
    if (state.value === 'pending') await (due ? due() : inflight)
    if (blocked.value) return
    if (wasShared && !form.shared && !await confirm({ title: t('settings.themes.unshareConfirm.title', { name: form.name.trim() }), text: t('settings.themes.unshareConfirm.text'), confirmLabel: t('settings.themes.unshareConfirm.confirm'), danger: true })) return
    await send()
  }
  finally { form.busy = false }
}

async function send() {
  error.value = ''
  const body = { name: form.name.trim(), base: form.base, colors: own.value, shared: form.shared }
  try {
    const saved = form.id
      ? await $fetch<Theme>(`/api/v1/themes/${form.id}` as string, { method: 'PATCH', body: { ...body, version: form.version } })
      : await $fetch<Theme>('/api/v1/themes' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    toasts.success(t(form.id ? 'settings.themes.saved' : 'settings.themes.created'))
    dialog.value?.close()
    emit('saved', saved)
    await refreshThemes(saved.id)
  }
  catch (e) {
    if (errorCode(e) === 'stale' && form.id) {
      error.value = t('settings.themes.editor.stale')
      try { fill(await $fetch<Theme>(`/api/v1/themes/${form.id}`)) }
      catch (e2) { error.value = message(e2) }
    }
    else error.value = message(e)
  }
}

// ---- import: read the text (writes nothing), then edit it before saving
const importText = ref('')
const imported = shallowRef<ThemePreviewResult | null>(null)
const importError = ref('')
const importBusy = ref(false)
async function read() {
  if (!importText.value.trim()) return
  importBusy.value = true
  importError.value = ''
  try { imported.value = await $fetch<ThemePreviewResult>('/api/v1/themes/import' as string, { method: 'POST', body: { text: importText.value, preview: true } }) }
  catch (e) {
    imported.value = null
    importError.value = message(e)
  }
  finally { importBusy.value = false }
}
function toEditor() {
  const r = imported.value
  if (!r) return
  fill({ name: r.name, base: r.base, ownColors: r.ownColors })
  form.mode = 'edit'
  void nextTick(() => nameInput.value?.focus())
}
const baseName = (b: 'light' | 'dark') => t(b === 'dark' ? 'settings.appearance.dark' : 'settings.appearance.light')
const title = computed(() => (form.mode === 'import' ? t('settings.themes.editor.titleImport') : form.id ? t('settings.themes.editor.titleEdit') : t('settings.themes.editor.titleNew')))
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="theme-editor-title" data-theme-editor @close="onClose">
      <div v-if="form.open" class="modal-box w-full max-w-5xl flex flex-col gap-4">
        <h2 id="theme-editor-title" class="section-title">{{ title }}</h2>

        <!-- Import: paste, read, then edit. -->
        <form v-if="form.mode === 'import'" class="flex flex-col gap-4" @submit.prevent="read">
          <label class="form-control">
            <span class="label">{{ t('settings.themes.import.text') }}</span>
            <textarea ref="importArea" v-model="importText" required maxlength="20480" rows="8" class="textarea textarea-sm w-full font-mono" aria-describedby="theme-import-help" spellcheck="false" />
            <span id="theme-import-help" class="text-meta muted">{{ t('settings.themes.import.help') }}</span>
          </label>
          <p v-if="importError" role="alert" class="text-sm text-error font-semibold">{{ importError }}</p>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-sm" :disabled="importBusy" :aria-busy="importBusy || undefined">{{ t('settings.themes.import.read') }}</button>
          </div>
          <!-- What was read is announced once it arrives. -->
          <div aria-live="polite">
            <div v-if="imported" class="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
              <section class="flex flex-col gap-2" aria-labelledby="theme-import-result">
                <h3 id="theme-import-result" class="text-sm font-semibold">{{ t('settings.themes.import.result', { name: imported.name, base: baseName(imported.base), source: t(`settings.themes.import.source.${imported.source ?? 'whitespring'}`) }) }}</h3>
                <p class="text-sm">{{ t(imported.contrast.ok ? 'settings.themes.contrast.summaryOk' : 'settings.themes.import.contrastFails') }}</p>
                <template v-if="imported.ignored?.length">
                  <h4 class="text-sm font-semibold mt-1">{{ t('settings.themes.import.ignored') }}</h4>
                  <ul class="text-sm list-disc pl-5" data-ignored-keys>
                    <li v-for="i in imported.ignored" :key="i.key"><code>{{ i.key }}</code>: {{ t(`settings.themes.import.reason.${i.reason}`) }}</li>
                  </ul>
                </template>
                <p v-else class="text-sm muted">{{ t('settings.themes.import.noneIgnored') }}</p>
              </section>
              <ThemePreview :variables="imported.variables" />
            </div>
          </div>
          <div class="modal-action mt-0">
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
            <button type="button" class="btn btn-sm btn-primary" :disabled="!imported" @click="toEditor">{{ t('settings.themes.import.continue') }}</button>
          </div>
        </form>

        <!-- Edit (new, imported or existing). -->
        <form v-else class="flex flex-col gap-4" @submit.prevent="save">
          <div class="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <div class="flex flex-col gap-4 min-w-0">
              <div class="grid gap-3 sm:grid-cols-2">
                <label class="form-control"><span class="label">{{ t('settings.themes.editor.name') }}</span>
                  <input ref="nameInput" v-model="form.name" required maxlength="60" class="input input-sm w-full" autocomplete="off">
                </label>
                <fieldset class="form-control">
                  <legend class="label">{{ t('settings.themes.editor.base') }}</legend>
                  <div class="flex gap-4 items-center min-h-8">
                    <label class="flex items-center gap-2 text-sm"><input v-model="form.base" type="radio" value="light" class="radio radio-sm" name="theme-base">{{ t('settings.appearance.light') }}</label>
                    <label class="flex items-center gap-2 text-sm"><input v-model="form.base" type="radio" value="dark" class="radio radio-sm" name="theme-base">{{ t('settings.appearance.dark') }}</label>
                  </div>
                </fieldset>
              </div>
              <p class="text-meta muted -mt-2">{{ t('settings.themes.editor.baseHelp') }}</p>
              <label class="flex items-start gap-2 text-sm">
                <input v-model="form.shared" type="checkbox" class="checkbox checkbox-sm mt-0.5" aria-describedby="theme-share-help">
                <span><span class="font-semibold">{{ t('settings.themes.editor.share') }}</span><br><span id="theme-share-help" class="text-meta muted">{{ t('settings.themes.editor.shareHelp') }}</span></span>
              </label>
              <fieldset class="flex flex-col gap-1">
                <legend class="text-sm font-semibold mb-1">{{ t('settings.themes.editor.colors') }}</legend>
                <div v-for="k in THEME_COLOR_KEYS" :key="k" class="color-row" :data-color="k">
                  <span :id="`theme-color-${k}`" class="text-sm">{{ colorName(k) }}</span>
                  <input type="color" class="color-swatch" :value="shown(k)" :aria-label="t('settings.themes.editor.picker', { color: colorName(k) })" @input="picked(k, ($event.target as HTMLInputElement).value)">
                  <input
                    class="input input-sm w-28 num" :value="hexValue(k)" maxlength="7" spellcheck="false" autocomplete="off"
                    :aria-label="t('settings.themes.editor.hex', { color: colorName(k) })" :aria-invalid="invalid(k) || undefined"
                    :aria-describedby="invalid(k) ? `theme-hex-error-${k}` : undefined"
                    @input="typed(k, ($event.target as HTMLInputElement).value)" @blur="left(k)"
                  >
                  <button v-if="own[k] || drafts[k] !== undefined" type="button" class="btn btn-ghost btn-xs" :aria-label="t('settings.themes.editor.resetLabel', { color: colorName(k) })" @click="reset(k)">{{ t('settings.themes.editor.reset') }}</button>
                  <span v-else class="text-meta muted px-2">{{ t('settings.themes.editor.fromBase') }}</span>
                  <span v-if="invalid(k)" :id="`theme-hex-error-${k}`" class="color-note text-meta text-error font-semibold">{{ t('settings.themes.editor.invalidHex') }}</span>
                </div>
              </fieldset>
            </div>

            <div class="flex flex-col gap-4 min-w-0">
              <ThemePreview :variables="result?.variables ?? null" />
              <section class="flex flex-col gap-2" aria-labelledby="theme-contrast-title">
                <div class="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 id="theme-contrast-title" class="text-sm font-semibold">{{ t('settings.themes.contrast.title') }}</h3>
                  <p class="text-meta" :class="state === 'error' ? 'text-error font-semibold' : 'muted'" role="status" aria-live="polite" data-contrast-state>
                    <template v-if="state === 'pending'">{{ t('settings.themes.editor.checking') }}</template>
                    <template v-else-if="state === 'invalid'">{{ t('settings.themes.editor.invalid') }}</template>
                    <template v-else-if="state === 'error'">{{ stateError }}</template>
                    <template v-else-if="report">{{ errors ? t('settings.themes.contrast.summaryErrors', { count: errors }) : report.warnings.length ? t('settings.themes.contrast.summaryWarnings') : t('settings.themes.contrast.summaryOk') }}</template>
                  </p>
                </div>
                <p class="text-meta muted">{{ t('settings.themes.contrast.help') }}</p>
                <ul v-if="result" class="flex flex-col gap-1 text-sm" :aria-busy="state === 'pending' || undefined" data-contrast-report>
                  <li v-for="c in result.contrast.checks" :key="c.pair" class="contrast-row" :data-verdict="verdict(c)">
                    <span class="font-semibold" :class="{ 'text-error': verdict(c) === 'error' }">{{ t(`settings.themes.contrast.${verdict(c)}`) }}</span>
                    <span>{{ pairLabel(c.pair) }}</span>
                    <span class="num muted">{{ t('settings.themes.contrast.ratio', { ratio: nf.format(c.ratio), minimum: nf.format(c.minimum) }) }}</span>
                  </li>
                </ul>
              </section>
            </div>
          </div>
          <p v-if="error" role="alert" class="text-sm text-error font-semibold">{{ error }}</p>
          <div class="modal-action mt-0 flex-wrap items-center">
            <p v-if="blocked" id="theme-save-blocked" class="text-meta muted mr-auto">{{ blocked }}</p>
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
            <button class="btn btn-sm btn-primary" :disabled="!!blocked || form.busy" :aria-busy="form.busy || undefined" :aria-describedby="blocked ? 'theme-save-blocked' : undefined">{{ t('settings.themes.editor.save') }}</button>
          </div>
        </form>
      </div>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

<style scoped>
.color-row { display: grid; grid-template-columns: minmax(8rem, 1fr) auto auto 6.5rem; align-items: center; gap: 0 0.5rem; padding-block: 0.25rem; border-top: 1px solid var(--line); }
.color-note { grid-column: 1 / -1; }
/* Narrow screens: the label takes its own line and the swatch, hex and reset share the next one. */
@media (max-width: 40rem) {
  .color-row { grid-template-columns: auto minmax(0, 1fr) auto; }
  .color-row > :first-child { grid-column: 1 / -1; }
}
.color-swatch { width: 2.25rem; height: 1.75rem; padding: 0; border: 1.5px solid var(--color-base-300); border-radius: 0.375rem; background: none; cursor: pointer; }
.color-swatch:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.contrast-row { display: grid; grid-template-columns: 6.5rem minmax(0, 1fr); gap: 0 0.5rem; }
.contrast-row > :nth-child(3) { grid-column: 2; }
</style>
