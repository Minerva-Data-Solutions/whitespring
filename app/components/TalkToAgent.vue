<script setup lang="ts">
// Opens a new conversation with an agent about this resource (agents-actius 02).
const props = defineProps<{ type: 'project' | 'task' | 'client_request', id: string, label: string }>()
const { t } = useI18n()
const to = computed(() => ({ path: '/conversations', query: { new: '1', resourceType: props.type, resourceId: props.id, title: props.label } }))
</script>

<template>
  <NuxtLink :to="to" class="btn btn-ghost btn-xs" :aria-label="`${t('conversations.talk')}: ${label}`">{{ t('conversations.talk') }}</NuxtLink>
</template>
