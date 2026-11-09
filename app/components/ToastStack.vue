<script setup lang="ts">
const { toasts } = useToasts()
const cls = { success: 'alert-success', error: 'alert-error', warning: 'alert-warning', info: 'alert-info' }
</script>

<template>
  <div class="toast toast-end z-50" aria-live="polite" role="status">
    <div v-for="toast in toasts" :key="toast.id" class="alert text-sm max-w-sm" :class="cls[toast.kind]">
      <span>{{ toast.text }}</span>
    </div>
  </div>
</template>
