<script setup lang="ts">
// Who reads what the client writes and sends on a project: them, the others of their account and the team. Names only.
const props = defineProps<{ names: string[] }>()
const { t } = useI18n()
const reader = usePortalReader()
/** Past these, the others are said in general words. */
const NAMED = 3
const text = computed(() => {
  const others = props.names.length > NAMED ? [t('portal.whoSees.others')] : props.names
  return t('portal.whoSees.text', { names: listNames([t('portal.whoSees.you'), ...others, t('portal.whoSees.team')]) })
})
</script>

<template>
  <p class="flex items-center gap-2 text-meta muted">
    <span class="flex shrink-0 -space-x-1.5">
      <AvatarDot v-if="reader !== null" :name="reader" />
      <AvatarDot v-for="(n, i) in names.slice(0, NAMED)" :key="i" :name="n" />
    </span>
    <span class="min-w-0">{{ text }}</span>
  </p>
</template>
