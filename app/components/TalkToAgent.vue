<script setup lang="ts">
// Opens a new conversation with an agent about this resource (agents-actius 02).
// `compact` = icon only (rows); `responsive` = icon only on a phone, icon and label from `sm` up (page headers).
const props = defineProps<{ type: 'project' | 'task' | 'client_request', id: string, label: string, compact?: boolean, responsive?: boolean }>()
const { t } = useI18n()
const to = computed(() => ({ path: '/conversations', query: { new: '1', resourceType: props.type, resourceId: props.id, title: props.label } }))
</script>

<template>
  <NuxtLink :to="to" class="btn btn-sm btn-ghost shrink-0" :class="compact ? 'btn-circle' : responsive ? 'gap-2 max-sm:btn-circle' : 'gap-2'" :aria-label="`${t('conversations.talk')}: ${label}`" :title="t('conversations.talk')">
    <AppIcon name="chat" :size="16" /><span v-if="!compact" :class="{ 'max-sm:hidden': responsive }">{{ t('conversations.talk') }}</span>
  </NuxtLink>
</template>
