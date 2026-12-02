<script setup lang="ts">
// The panel a `409 stale` opens where something is edited (a document draft, a quote's billing plan): it says that the
// saved version changed and that the edits are kept, shows what to decide, and holds the ways out. Its title takes the
// focus when it opens and whenever «Revisa el conflicte» is used (`#<id>-title`, tabindex -1). `nested`: inside another
// card (the billing plan), with a lower heading and no card of its own.
const props = withDefaults(defineProps<{ id: string, title: string, nested?: boolean }>(), { nested: false })
const heading = ref<HTMLElement | null>(null)
defineExpose({ focus: () => heading.value?.focus() })
const tag = computed(() => (props.nested ? 'h3' : 'h2'))
</script>

<template>
  <section
    :class="nested ? 'rounded-box border-[1.5px] border-[var(--brand)] bg-base-100 p-3 sm:p-4 flex flex-col gap-3' : 'card bg-base-100 border-[var(--brand)] raised'"
    :aria-labelledby="`${id}-title`" :aria-describedby="`${id}-help`"
  >
    <div :class="nested ? 'contents' : 'card-body gap-3'">
      <component :is="tag" :id="`${id}-title`" ref="heading" tabindex="-1" class="section-title outline-offset-4">{{ title }}</component>
      <div :id="`${id}-help`" class="text-sm flex flex-col gap-1.5"><slot name="help" /></div>
      <slot />
      <div class="flex flex-wrap gap-2"><slot name="actions" /></div>
    </div>
  </section>
</template>
