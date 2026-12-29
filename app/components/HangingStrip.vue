<script setup lang="ts">
// The strip as it hangs from the tree (well-done 02): long and narrow with its band, its hole and the mark of its kind;
// a private one is tied in a knot, so its shape tells it apart as well.
import type { StripKind } from '~/utils/well-done'
defineProps<{ kind: StripKind, size?: number }>()
</script>

<template>
  <svg v-if="kind === 'private'" aria-hidden="true" focusable="false" :class="`paper-${kind}`" :width="30 * (size ?? 1)" :height="40 * (size ?? 1)" viewBox="0 0 30 40">
    <path d="M10 20 4 38 12 36Z" fill="var(--paper-band)" /><path d="M19 20 26 37 17 36Z" fill="var(--paper)" />
    <path d="M4 8 24 2 27 11 7 20Z" fill="var(--paper)" /><path d="M5 3 27 13 23 22 3 11Z" fill="var(--paper-light)" /><path d="M5 3 27 13 26 15.5 4 5.5Z" fill="var(--paper-band)" opacity=".5" />
    <path d="M-3.8-.6H3.8V4.6H-3.8ZM-2.3-.6V-2.4A2.3 2.3 0 0 1 2.3-2.4V-.6" transform="translate(14.5 12.5) scale(.75)" fill="none" stroke="var(--paper-ink)" stroke-width="1.7" stroke-linejoin="round" />
  </svg>
  <svg v-else aria-hidden="true" focusable="false" :class="`paper-${kind}`" :width="26 * (size ?? 1)" :height="62 * (size ?? 1)" viewBox="0 0 26 62">
    <rect x="5" y="1" width="16" height="60" fill="var(--paper)" /><rect x="5" y="1" width="16" height="9" fill="var(--paper-band)" /><circle cx="13" cy="5.5" r="1.7" fill="#fbf8f2" />
    <path v-if="kind === 'received'" d="M0 4.6C-6 .6-4.9-4.4-2.2-4.4-1-4.4-.3-3.7 0-2.9.3-3.7 1-4.4 2.2-4.4 4.9-4.4 6 .6 0 4.6Z" transform="translate(13 19)" fill="var(--paper-ink)" />
    <path v-else d="M-3.6 5V-4.8M-3.6-4.4H4.2L2.2-1.7 4.2 1H-3.6" transform="translate(13 19)" fill="none" stroke="var(--paper-ink)" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" />
    <path d="M10.5 29V54M15.5 29V46" stroke="var(--paper-ink)" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="5 3 8 3" opacity=".65" />
  </svg>
</template>
