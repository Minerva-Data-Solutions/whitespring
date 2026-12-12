<script setup lang="ts">
// A person's initial in a small circle (visual-redesign OR-11); dashed «?» for nobody. Decorative: the name is always
// written next to it or in the parent's label.
const props = defineProps<{ name: string | null | undefined, size?: 'sm' | 'md' }>()
const TONES = ['--tone-sage', '--tone-sky', '--tone-sand', '--tone-lilac', '--tone-teal', '--tone-rose']
const tone = computed(() => {
  const n = props.name ?? ''
  let h = 0
  for (const ch of n) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return `var(${TONES[h % TONES.length]})`
})
</script>

<template>
  <span
    aria-hidden="true" class="inline-grid place-items-center shrink-0 rounded-full border font-semibold"
    :class="[size === 'md' ? 'size-7 text-xs' : 'size-6 text-[0.7rem]', name ? 'border-(--edge)' : 'border-dashed border-current muted']"
    :style="name ? { background: tone } : undefined"
  >{{ name ? name.trim().charAt(0).toUpperCase() : '?' }}</span>
</template>
