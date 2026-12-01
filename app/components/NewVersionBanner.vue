<script setup lang="ts">
// A deployment happened while this window was open (an installed app can stay open for days). It only says so: the
// page never reloads by itself, and the button asks first when a form has unsaved edits.
const { t } = useI18n()
const ready = useState('new-version', () => false)
const discard = useDiscard()
async function reload() {
  if (await discard(hasUnsavedEdits())) window.location.reload()
}
</script>

<template>
  <div role="status" data-new-version>
    <div v-if="ready" class="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 sm:px-8 lg:px-10 py-2 text-sm border-b border-base-300 bg-[var(--tone-sky)]">
      <AppIcon name="spark" :size="18" class="shrink-0" />
      <p class="flex-1 min-w-48"><strong>{{ t('connection.newVersion') }}.</strong> {{ t('connection.newVersionText') }}</p>
      <button type="button" class="btn btn-sm" @click="reload">{{ t('connection.newVersionReload') }}</button>
    </div>
  </div>
</template>
