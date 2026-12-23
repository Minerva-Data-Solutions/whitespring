<script setup lang="ts">
// A person in a small circle, by the initials of their name and surname (visual-redesign OR-11; v0.44.0); an agent in
// a square, dashed «?» for nobody. Decorative: the name is always written next to it or in the parent's label.
const props = withDefaults(defineProps<{ name: string | null | undefined, size?: keyof typeof SIZES, agent?: boolean }>(), { size: 'sm', agent: false })
const TONES = ['--tone-sage', '--tone-sky', '--tone-sand', '--tone-lilac', '--tone-teal', '--tone-rose']
const tone = computed(() => {
  const n = props.name ?? ''
  let h = 0
  for (const ch of n) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return `var(${TONES[h % TONES.length]})`
})
</script>

<script lang="ts">
const SIZES = { sm: 'size-6 text-[0.7rem]', md: 'size-9 text-sm', lg: 'size-11 text-base', xl: 'size-15 text-xl' }
</script>

<template>
  <span
    aria-hidden="true" class="inline-grid place-items-center shrink-0 border font-semibold"
    :class="[SIZES[size], agent ? 'rounded-field' : 'rounded-full', name ? 'border-(--edge)' : 'border-dashed border-current muted']"
    :style="name ? { background: tone } : undefined"
  >{{ name ? initials(name) : '?' }}</span>
</template>
