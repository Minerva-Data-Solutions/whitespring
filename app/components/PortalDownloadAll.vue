<script setup lang="ts">
// «Baixa-ho tot»: the latest published version of every file, in one ZIP.
defineProps<{ projectId: string }>()
const { t } = useI18n()
</script>

<template>
  <a :href="`/api/v1/portal/projects/${projectId}/files.zip`" download class="btn gap-2 pointer-coarse:h-11"><AppIcon name="download" :size="16" />{{ t('portal.files.all') }}</a>
</template>
