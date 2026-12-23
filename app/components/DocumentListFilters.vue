<script setup lang="ts">
// The search and filters of the invoice and quote lists (accounting-invoicing OR-3, OR-8): the search is always there;
// the rest sits behind «Filtres» (a disclosure) whose button says how many are on, so the list itself comes first.
const props = defineProps<{ id: string, count: number, placeholder: string }>()
const emit = defineEmits<{ clear: [] }>()
const q = defineModel<string>('q', { required: true })
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <label class="input input-sm search-field flex-1 min-w-48 sm:flex-none sm:w-80"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span>
        <input v-model="q" type="search" maxlength="100" :placeholder="placeholder">
      </label>
      <button type="button" class="btn btn-sm gap-2" :aria-expanded="open" :aria-controls="props.id" @click="open = !open">
        {{ t('accounting.filters.title') }}
        <span v-if="count" class="badge badge-sm num">{{ count }}<span class="sr-only">&nbsp;{{ t('accounting.filters.active', { n: count }, count) }}</span></span>
        <AppIcon name="right" :size="14" :class="open ? '-rotate-90' : 'rotate-90'" />
      </button>
      <button v-if="count" type="button" class="btn btn-ghost btn-sm" @click="emit('clear')">{{ t('accounting.filters.clear') }}</button>
    </div>
    <div v-if="open" :id="props.id" role="group" :aria-label="t('accounting.filters.title')" class="unfold flex flex-wrap items-end gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4">
      <slot />
    </div>
  </div>
</template>
