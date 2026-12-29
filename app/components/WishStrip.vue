<script setup lang="ts">
// A «tira de desig» opened (well-done 02): the strip that hangs from the tree, larger and with its text across. The
// paper keeps its colour in every theme, and so does its ink.
import { STRIP_ICONS, type StripKind } from '~/utils/well-done'
defineProps<{ kind: StripKind, /** What it is, when it is not simply its kind. */ label?: string }>()
const { t } = useI18n()
</script>

<template>
  <div class="wish-strip" :class="`paper-${kind}`">
    <span class="wish-hole" aria-hidden="true" />
    <p class="wish-kind"><AppIcon :name="STRIP_ICONS[kind]" :size="16" />{{ label ?? t(`wellDone.kinds.${kind}`) }}</p>
    <slot />
  </div>
</template>

<style scoped>
.wish-strip {
  position: relative; display: flex; flex-direction: column; gap: .5rem; width: 100%; max-width: 15rem; min-height: 17rem; padding: 3.25rem 1.125rem 1.25rem;
  background: linear-gradient(var(--paper-band) 2.125rem, var(--paper) 2.125rem); color: var(--paper-ink); transform-origin: 50% 0;
}
.wish-hole { position: absolute; top: .7rem; left: 50%; width: .7rem; height: .7rem; margin-left: -.35rem; border-radius: 50%; background: var(--color-base-100); }
.wish-kind { display: flex; align-items: center; gap: .375rem; font-size: .8125rem; font-weight: 600; }
.wish-strip :deep(.wish-text) { font-size: 1.0625rem; line-height: 1.4; font-weight: 500; white-space: pre-wrap; overflow-wrap: anywhere; text-wrap: pretty; }
.wish-strip :deep(.wish-by) { margin-top: auto; font-size: .8125rem; line-height: 1.4; font-weight: 600; overflow-wrap: anywhere; }
.wish-strip :deep(.wish-when) { font-weight: 400; }
.wish-strip :deep(a), .wish-strip :deep(button) { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.wish-strip :deep(:focus-visible) { outline: 2px solid var(--paper-ink); outline-offset: 2px; }
</style>
