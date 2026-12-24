<script setup lang="ts">
// How many conversations of a project have something unread, on its tab.
const props = defineProps<{ projectId: string }>()
const { t } = useI18n()
const { data } = useUnreadCount('/api/v1/portal')
const n = computed(() => data.value?.conversations?.[props.projectId] ?? 0)
</script>

<template>
  <span v-if="n" class="badge badge-sm bg-(--tone-rose) text-base-content num">{{ n }}<span class="sr-only"> {{ t('portal.chat.unread') }}</span></span>
</template>
