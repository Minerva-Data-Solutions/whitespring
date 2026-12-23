<script setup lang="ts">
// «Sense connexió» with the app open (installable-app 05): a strip that says it, with text and an icon. It does not
// replace each list's own error and disables nothing. When the connection is back it goes away; if the page could
// not be read again without risking what is being written, it says so and offers to do it.
const { t } = useI18n()
const { offline, stale, check } = useConnectivity()
const discard = useDiscard()
const toasts = useToasts()
// The strip sits behind a modal dialog's backdrop: whoever is writing in one is told there (toasts move into it).
watch(offline, (now) => { if (now && document.querySelector('dialog[open]')) toasts.warning(t('connection.offline')) })
/** Read the page's data again; asks first if a form has unsaved edits. */
async function reload() {
  if (!await discard(hasUnsavedEdits())) return
  stale.value = false
  await refreshNuxtData()
}
const strip = 'unfold flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 sm:px-8 lg:px-10 py-2 text-sm border-b border-(--edge)'
</script>

<template>
  <!-- The live region is always in the page, so what appears in it is announced. -->
  <div role="status" data-connection>
    <div v-if="offline" :class="[strip, 'bg-[var(--tone-sand)]']">
      <AppIcon name="offline" :size="18" class="shrink-0" />
      <p class="flex-1 min-w-48"><strong>{{ t('connection.offline') }}.</strong> {{ t('connection.offlineText') }}</p>
      <button type="button" class="btn btn-sm" @click="check()">{{ t('connection.retry') }}</button>
    </div>
    <div v-else-if="stale" :class="[strip, 'bg-[var(--tone-sky)]']">
      <AppIcon name="refresh" :size="18" class="shrink-0" />
      <p class="flex-1 min-w-48"><strong>{{ t('connection.back') }}.</strong> {{ t('connection.backText') }}</p>
      <button type="button" class="btn btn-sm" @click="reload()">{{ t('connection.reload') }}</button>
    </div>
  </div>
</template>
