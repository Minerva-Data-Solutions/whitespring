<script setup lang="ts">
// Keyboard shortcuts (v0.33.x, from product/design/dreceres): every shortcut of the app, from the same registry and rows
// as the `?` help (`useShortcutHelp`), so the two never disagree. A drawn keyboard colours each key with a shortcut by
// its group; pressing one shows only the rows that use it (pressed again, or «Mostra-les totes», shows them all). ⌘ or
// Ctrl comes from this device (`useShortcutLabel`). The registry fills in the browser, so the list is drawn once mounted.
import { SHORTCUT_GROUPS, keyGroup, type ShortcutGroup } from '~/utils/shortcuts'

const { t, te } = useI18n()
useHead({ title: t('shortcuts.title') })
const { query, key, rows, groups, count, total, keysOf, singleKeyOff } = useShortcutHelp()
const { label: keyLabel, platform } = useShortcutLabel()

const ready = ref(false)
onMounted(() => { ready.value = true })

// A Catalan keyboard's letters; `/` and `?` at the end of the last row, as the help writes them.
const KEY_ROWS = [['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'], ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ', 'ç'], ['z', 'x', 'c', 'v', 'b', 'n', 'm', '/', '?']]
const HINT_KEY: Record<string, string> = { '/': 'slash', '?': 'question' }
interface DrawnKey { key: string, cap: string, group: ShortcutGroup | null, hint: string }
const keyboard = computed<DrawnKey[][]>(() => KEY_ROWS.map(row => row.map((k) => {
  const path = `shortcuts.page.keyHints.${HINT_KEY[k] ?? k}`
  const group = te(path) ? keyGroup(rows.value, k) : null
  return { key: k, cap: k.toLocaleUpperCase(), group, hint: group ? t(path) : '' }
})))
/** The tones the keyboard uses, in the help's order. */
const legend = computed(() => {
  const used = new Set(keyboard.value.flat().map(k => k.group))
  return SHORTCUT_GROUPS.filter(g => used.has(g))
})

const keyButtons = ref<HTMLButtonElement[]>([])
function press(k: string) { key.value = key.value === k ? '' : k }
function showAll() {
  const was = key.value
  key.value = ''
  void nextTick(() => keyButtons.value.find(b => b.dataset.key === was)?.focus())
}
const status = computed(() => (count.value === total.value ? t('shortcuts.count', { n: count.value }, count.value) : t('shortcuts.page.of', { n: count.value, total: total.value }, count.value)))
const alt = computed(() => (platform.value === 'mac' ? '⌥' : 'Alt'))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('shortcuts.title')" :subtitle="t('shortcuts.page.lede')">
      <template #actions>
        <label class="form-control w-72 max-w-full">
          <span class="label text-sm">{{ t('shortcuts.search') }}</span>
          <input v-model="query" type="search" class="input input-sm w-full" autocomplete="off" :placeholder="t('shortcuts.searchPlaceholder', { palette: keyLabel('mod+k') })" aria-describedby="shortcuts-page-count">
        </label>
      </template>
    </PageHeader>

    <template v-if="ready">
      <div class="card bg-base-100 raised sk-board" role="group" :aria-label="t('shortcuts.page.keyboard')">
        <div class="sk-rows">
          <div v-for="(row, i) in keyboard" :key="i" class="sk-row">
            <template v-for="k in row" :key="k.key">
              <button
                v-if="k.group" ref="keyButtons" type="button" class="sk-key" :class="`sk-g-${k.group}`" :data-key="k.key"
                :aria-pressed="key === k.key" :aria-label="t('shortcuts.page.key', { key: k.cap, hint: k.hint })" @click="press(k.key)"
              >
                <b>{{ k.cap }}</b> <small>{{ k.hint }}</small>
              </button>
              <span v-else class="sk-key dim" aria-hidden="true"><b>{{ k.cap }}</b></span>
            </template>
          </div>
        </div>
        <ul class="flex flex-wrap gap-x-4 gap-y-2 mt-4 text-sm" :aria-label="t('shortcuts.page.legend')">
          <li v-for="g in legend" :key="g" class="inline-flex items-center gap-1.5"><span class="sk-swatch" :class="`sk-g-${g}`" aria-hidden="true" />{{ t(`shortcuts.groups.${g}`) }}</li>
        </ul>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <p id="shortcuts-page-count" role="status" class="muted">
          {{ key ? `${status} ${t('shortcuts.page.withKey')} ` : status }}<kbd v-if="key" class="kbd kbd-sm">{{ key.toLocaleUpperCase() }}</kbd>
        </p>
        <button v-if="key" type="button" class="btn btn-sm" @click="showAll">{{ t('shortcuts.page.showAll') }}</button>
      </div>
      <p v-if="singleKeyOff" class="text-sm -mt-2">
        {{ t('shortcuts.singleKeyOff') }}
        <NuxtLink :to="{ path: '/settings', query: { tab: 'keyboard' } }" class="link">{{ t('shortcuts.changeIt') }}</NuxtLink>
      </p>

      <div v-if="count" class="sk-groups">
        <section v-for="g in groups" :key="g.group" class="card bg-base-100 sk-group" :class="`sk-g-${g.group}`" :aria-labelledby="`sk-h-${g.group}`">
          <div class="sk-head">
            <h2 :id="`sk-h-${g.group}`" class="section-title">{{ t(`shortcuts.groups.${g.group}`) }}</h2>
            <span>{{ t(`shortcuts.page.groupHints.${g.group}`) }}</span>
          </div>
          <table class="table">
            <tbody>
              <tr v-for="s in g.rows" :key="s.name">
                <td class="w-40 sm:w-52"><ShortcutKeys :caps="keysOf(s)" size="md" /></td>
                <td>{{ s.label }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
      <p v-else class="card bg-base-100 p-6 text-center muted">{{ t('shortcuts.none') }}</p>
    </template>
    <p v-else class="muted">{{ t('app.loading') }}</p>

    <div class="card bg-base-100">
      <div class="card-body grid gap-5 sm:grid-cols-3">
        <div>
          <h2 class="section-title mb-1">{{ t('shortcuts.page.offTitle') }}</h2>
          <p class="text-sm">{{ t('shortcuts.page.offText', { palette: keyLabel('mod+k'), assistant: keyLabel('mod+j') }) }}</p>
          <NuxtLink :to="{ path: '/settings', query: { tab: 'keyboard' } }" class="link text-sm mt-1 inline-block">{{ t('shortcuts.page.offLink') }}</NuxtLink>
        </div>
        <div>
          <h2 class="section-title mb-1">{{ t('shortcuts.page.layoutTitle') }}</h2>
          <p class="text-sm">{{ t('shortcuts.page.layoutText', { alt }) }}</p>
        </div>
        <div>
          <h2 class="section-title mb-1">{{ t('shortcuts.page.undoTitle') }}</h2>
          <p class="text-sm">{{ t('shortcuts.page.undoText', { undo: keyLabel('mod+z') }) }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
