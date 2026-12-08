<script setup lang="ts">
// «Facturat | Cobrat i pagat» on the accounting home (treasury OR-5b; accounting-home-glance, UI review round 1): two
// native radio buttons in a fieldset (arrow keys; the chosen one in ink, so it never depends on colour), beside «Resultat
// del període», the first block it changes: today's cards and the cash flow above it do not depend on it. The line under
// it says what the chosen basis counts. The state is `useDashboardQuery`'s.
import type { DashboardQueryState } from '~/composables/useDashboardQuery'

const props = defineProps<{ query: DashboardQueryState }>()
const { t } = useI18n()
const uid = useId()
const { basis, prefs } = props.query
</script>

<template>
  <fieldset class="flex flex-col gap-1 min-w-0 max-w-full" :aria-describedby="`${uid}-help`">
    <legend class="sr-only">{{ t('accounting.dashboard.basis') }}</legend>
    <div class="seg self-start">
      <label v-for="b in (['accrual', 'cash'] as const)" :key="b" class="seg-item">
        <input v-model="basis" type="radio" :name="`${uid}-basis`" :value="b" class="sr-only">{{ t(`accounting.dashboard.bases.${b}`) }}
      </label>
    </div>
    <p :id="`${uid}-help`" class="text-meta muted">{{ t(`accounting.dashboard.basisHelp.${prefs.basis}`) }}</p>
  </fieldset>
</template>

<style scoped>
/* Two radio buttons drawn as one segmented control; the chosen one is ink on paper, so it reads without colour, and the
   focus ring of the radio goes round the control. */
.seg { display: inline-flex; max-width: 100%; border: 1.5px solid var(--color-base-300); border-radius: var(--radius-field); overflow: hidden; background: var(--color-base-100); }
.seg-item { display: inline-flex; align-items: center; min-height: 2.25rem; padding: 0 0.875rem; font-size: 0.875rem; font-weight: 600; cursor: pointer; user-select: none; }
.seg-item + .seg-item { border-left: 1.5px solid var(--color-base-300); }
.seg-item:hover { background: var(--hover); }
.seg-item:has(input:checked) { background: var(--sel-bg); color: var(--sel-fg); box-shadow: inset 0 0 0 1.5px var(--sel-edge); }
.seg:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
@media (pointer: coarse) { .seg-item { min-height: 2.75rem; } }
</style>
