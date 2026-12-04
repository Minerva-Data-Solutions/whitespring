<script setup lang="ts">
// «Exporta» of a list or a page (accounting-treasury refactor): a disclosure (`details`/`summary`) whose panel holds the
// download links (default slot). Esc closes it and gives the focus back to its button, as the link that had it is
// hidden. On a phone the panel takes the header's width (anchored to the button it would leave the screen on the
// left); from `sm` it hangs from the button, `panelClass` sets its width.
withDefaults(defineProps<{ label: string, panelClass?: string }>(), { panelClass: 'sm:w-80' })

function close(e: KeyboardEvent) {
  const menu = e.currentTarget as HTMLDetailsElement
  if (!menu.open) return
  menu.open = false
  menu.querySelector('summary')?.focus()
}
</script>

<template>
  <details class="sm:relative group" @keydown.esc="close">
    <summary class="btn btn-sm gap-2 list-none [&::-webkit-details-marker]:hidden"><AppIcon name="download" :size="16" />{{ label }}</summary>
    <div class="absolute inset-x-0 sm:inset-x-auto sm:right-0 z-20 mt-1 max-w-[calc(100vw-2rem)] rounded-box border-[1.5px] border-base-content bg-base-100 raised p-3 flex flex-col gap-2" :class="panelClass">
      <slot />
    </div>
  </details>
</template>
